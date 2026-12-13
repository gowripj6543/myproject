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

function uniqueStrings(values) {
  return [...new Set((values || []).filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim()))];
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

  const origin = entries.find((e) => typeof e.origin === 'string' && e.origin.trim())?.origin.trim() || '';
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

export function createDictionaryService({ baseUrl, fetchImpl = fetch } = {}) {
  const apiBase = (baseUrl || 'https://api.dictionaryapi.dev/api/v2/entries/en').replace(/\/+$/, '');

  return {
    async lookupWord(word) {
      const url = `${apiBase}/${encodeURIComponent(word)}`;
      let response;
      try {
        response = await fetchImpl(url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(8000),
        });
      } catch (error) {
        throw new DictionaryUpstreamError(`Dictionary lookup failed: ${error.message}`);
      }

      if (response.status === 404) {
        throw new DictionaryNotFoundError(word);
      }

      if (!response.ok) {
        throw new DictionaryUpstreamError(`Dictionary service responded with HTTP ${response.status}.`);
      }

      const payload = await response.json();
      return normalizeDictionaryEntries(payload, word);
    },
  };
}
