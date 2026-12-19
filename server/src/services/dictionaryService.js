export class DictionaryNotFoundError extends Error {
  constructor(word) {
    super(`No dictionary entry found for "${word}".`);
    this.name = 'DictionaryNotFoundError';
    this.statusCode = 404;
  }
}

export class DictionaryUpstreamError extends Error {
  constructor(message = 'Unable to reach the dictionary service.') {
    super(message);
    this.name = 'DictionaryUpstreamError';
    this.statusCode = 502;
  }
}

const DATAMUSE_POS_MAP = {
  n: 'noun',
  v: 'verb',
  adj: 'adjective',
  adv: 'adverb',
  u: 'other',
};

function uniqueStrings(values) {
  return [
    ...new Set(
      (values || [])
        .filter((item) => typeof item === 'string' && item.trim())
        .map((item) => item.trim())
    ),
  ];
}

function stripHtml(value) {
  return String(value || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeDictionaryEntries(entries, fallbackWord = '') {
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new DictionaryNotFoundError(fallbackWord);
  }

  const primary = entries[0];
  const word = (primary.word || fallbackWord).trim().toLowerCase();

  const seenPhonetics = new Set();
  const phonetics = [];
  let primaryPhonetic = (primary.phonetic || '').trim();

  for (const entry of entries) {
    if (!primaryPhonetic && entry.phonetic) {
      primaryPhonetic = entry.phonetic.trim();
    }
    for (const item of entry.phonetics || []) {
      const text = (item?.text || '').trim();
      const audio = (item?.audio || '').trim();
      if (!text && !audio) continue;
      if (!primaryPhonetic && text) primaryPhonetic = text;
      const key = `${text}|${audio}`;
      if (!seenPhonetics.has(key)) {
        seenPhonetics.add(key);
        phonetics.push({ text, audio });
      }
    }
  }

  // Merge meanings across entries sharing the same part of speech
  const meaningsByPos = new Map();
  for (const entry of entries) {
    for (const meaning of entry.meanings || []) {
      const partOfSpeech = (meaning?.partOfSpeech || 'other').trim().toLowerCase();
      if (!meaningsByPos.has(partOfSpeech)) {
        meaningsByPos.set(partOfSpeech, {
          partOfSpeech,
          definitions: [],
          synonyms: [],
          antonyms: [],
        });
      }
      const bucket = meaningsByPos.get(partOfSpeech);
      bucket.synonyms.push(...(meaning.synonyms || []));
      bucket.antonyms.push(...(meaning.antonyms || []));

      for (const def of meaning.definitions || []) {
        if (!def?.definition || !def.definition.trim()) continue;
        bucket.definitions.push({
          definition: def.definition.trim(),
          example: (def.example || '').trim(),
          synonyms: uniqueStrings(def.synonyms),
          antonyms: uniqueStrings(def.antonyms),
        });
      }
    }
  }

  const meanings = [...meaningsByPos.values()]
    .filter((m) => m.definitions.length > 0)
    .map((m) => ({
      ...m,
      synonyms: uniqueStrings(m.synonyms),
      antonyms: uniqueStrings(m.antonyms),
    }));

  const origin =
    entries.find((e) => typeof e.origin === 'string' && e.origin.trim())?.origin.trim() || '';
  const sourceUrls = uniqueStrings(entries.flatMap((e) => e.sourceUrls || []));

  return {
    word,
    phonetic: primaryPhonetic,
    phonetics,
    origin,
    meanings,
    sourceUrls,
  };
}

export function normalizeWiktionaryPayload(payload, word) {
  const sections = Array.isArray(payload?.en) ? payload.en : [];
  const meaningsByPos = new Map();

  for (const section of sections) {
    const partOfSpeech = (section?.partOfSpeech || 'other').trim().toLowerCase();
    if (!meaningsByPos.has(partOfSpeech)) {
      meaningsByPos.set(partOfSpeech, {
        partOfSpeech,
        definitions: [],
        synonyms: [],
        antonyms: [],
      });
    }
    const bucket = meaningsByPos.get(partOfSpeech);

    for (const item of section.definitions || []) {
      const definition = stripHtml(item?.definition);
      if (!definition) continue;
      const rawExample = item?.parsedExamples?.[0]?.example || item?.examples?.[0] || '';
      bucket.definitions.push({
        definition,
        example: stripHtml(rawExample),
        synonyms: [],
        antonyms: [],
      });
    }
  }

  const meanings = [...meaningsByPos.values()].filter((m) => m.definitions.length > 0);
  if (meanings.length === 0) {
    throw new DictionaryNotFoundError(word);
  }

  return {
    word: word.trim().toLowerCase(),
    phonetic: '',
    phonetics: [],
    origin: '',
    meanings,
    sourceUrls: [`https://en.wiktionary.org/wiki/${encodeURIComponent(word.trim().toLowerCase())}`],
  };
}

export function normalizeDatamusePayload(payload, word) {
  const normalizedWord = word.trim().toLowerCase();
  const match = Array.isArray(payload)
    ? payload.find((item) => item?.word?.toLowerCase() === normalizedWord && Array.isArray(item.defs))
    : null;

  if (!match || match.defs.length === 0) {
    throw new DictionaryNotFoundError(word);
  }

  const meaningsByPos = new Map();
  for (const rawDef of match.defs) {
    const tabIndex = rawDef.indexOf('\t');
    const posCode = tabIndex >= 0 ? rawDef.slice(0, tabIndex).trim().toLowerCase() : 'u';
    const defText = (tabIndex >= 0 ? rawDef.slice(tabIndex + 1) : rawDef).trim();
    if (!defText) continue;

    const partOfSpeech = DATAMUSE_POS_MAP[posCode] || 'other';
    if (!meaningsByPos.has(partOfSpeech)) {
      meaningsByPos.set(partOfSpeech, {
        partOfSpeech,
        definitions: [],
        synonyms: [],
        antonyms: [],
      });
    }
    meaningsByPos.get(partOfSpeech).definitions.push({
      definition: defText,
      example: '',
      synonyms: [],
      antonyms: [],
    });
  }

  const meanings = [...meaningsByPos.values()].filter((m) => m.definitions.length > 0);
  if (meanings.length === 0) {
    throw new DictionaryNotFoundError(word);
  }

  return {
    word: normalizedWord,
    phonetic: '',
    phonetics: [],
    origin: '',
    meanings,
    sourceUrls: ['https://www.datamuse.com/api/'],
  };
}

export function createDictionaryService({
  baseUrl,
  wiktionaryBaseUrl = 'https://en.wiktionary.org/api/rest_v1/page/definition',
  datamuseBaseUrl = 'https://api.datamuse.com/words',
  fetchImpl = fetch,
  enableFallbacks = true,
} = {}) {
  const apiBase = (baseUrl || 'https://api.dictionaryapi.dev/api/v2/entries/en').replace(/\/+$/, '');
  const wiktionaryBase = wiktionaryBaseUrl.replace(/\/+$/, '');
  const datamuseBase = datamuseBaseUrl.replace(/\/+$/, '');

  async function fetchJson(url, headers = {}) {
    let response;
    try {
      response = await fetchImpl(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Wordhaven/1.0',
          ...headers,
        },
        signal: AbortSignal.timeout(8000),
      });
    } catch (error) {
      throw new DictionaryUpstreamError(`Dictionary lookup failed: ${error.message}`);
    }

    if (response.status === 404) {
      return { notFound: true };
    }

    if (!response.ok) {
      throw new DictionaryUpstreamError(`Dictionary service responded with HTTP ${response.status}.`);
    }

    try {
      return { data: await response.json() };
    } catch (error) {
      throw new DictionaryUpstreamError(`Invalid dictionary response: ${error.message}`);
    }
  }

  async function lookupPrimary(word) {
    const result = await fetchJson(`${apiBase}/${encodeURIComponent(word)}`);
    if (result.notFound) {
      throw new DictionaryNotFoundError(word);
    }
    return normalizeDictionaryEntries(result.data, word);
  }

  async function lookupWiktionary(word) {
    const result = await fetchJson(`${wiktionaryBase}/${encodeURIComponent(word)}`);
    if (result.notFound) {
      throw new DictionaryNotFoundError(word);
    }
    return normalizeWiktionaryPayload(result.data, word);
  }

  async function lookupDatamuse(word) {
    const result = await fetchJson(
      `${datamuseBase}?sp=${encodeURIComponent(word)}&md=d&max=1`
    );
    if (result.notFound) {
      throw new DictionaryNotFoundError(word);
    }
    return normalizeDatamusePayload(result.data, word);
  }

  return {
    async lookupWord(word) {
      try {
        return await lookupPrimary(word);
      } catch (primaryError) {
        if (primaryError instanceof DictionaryNotFoundError || !enableFallbacks) {
          throw primaryError;
        }
        // Fallback when dictionaryapi.dev blocks datacenter IPs (e.g. HTTP 403 on AWS EC2)
        try {
          return await lookupWiktionary(word);
        } catch (wiktionaryError) {
          if (wiktionaryError instanceof DictionaryNotFoundError) {
            throw wiktionaryError;
          }
          try {
            return await lookupDatamuse(word);
          } catch (datamuseError) {
            if (datamuseError instanceof DictionaryNotFoundError) {
              throw datamuseError;
            }
            throw primaryError;
          }
        }
      }
    },
  };
}
