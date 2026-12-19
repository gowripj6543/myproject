import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import {
  createDictionaryService,
  normalizeDictionaryEntries,
  DictionaryNotFoundError,
  DictionaryUpstreamError,
} from '../src/services/dictionaryService.js';

function createInMemoryWordModel() {
  const store = new Map();

  function wrapDoc(data) {
    return {
      ...data,
      async save() {
        const { save: _save, ...plain } = this;
        store.set(this.word, structuredClone(plain));
        return this;
      },
    };
  }

  return {
    async findOne(query) {
      const record = store.get(query.word);
      return record ? wrapDoc(structuredClone(record)) : null;
    },
    async findOneAndUpdate(query, update, options = {}) {
      const existing = store.get(query.word);
      if (!existing && !options.upsert) {
        return null;
      }

      const base = existing
        ? structuredClone(existing)
        : {
            word: query.word,
            phonetic: '',
            phonetics: [],
            origin: '',
            meanings: [],
            sourceUrls: [],
            lookupCount: 0,
            lastLookedUpAt: new Date(),
            isSaved: false,
            savedAt: null,
            note: '',
            ...(update.$setOnInsert || {}),
          };

      if (update.$set) {
        Object.assign(base, structuredClone(update.$set));
      }
      if (update.$inc) {
        for (const [key, delta] of Object.entries(update.$inc)) {
          base[key] = (base[key] || 0) + delta;
        }
      }

      store.set(base.word, base);
      return wrapDoc(structuredClone(base));
    },
    find(filter = {}) {
      let rows = [...store.values()].map((item) => structuredClone(item));
      if (typeof filter.isSaved === 'boolean') {
        rows = rows.filter((item) => Boolean(item.isSaved) === filter.isSaved);
      }
      if (Array.isArray(filter.$or)) {
        rows = rows.filter((item) =>
          filter.$or.some((cond) => {
            const [field, regex] = Object.entries(cond)[0];
            return regex.test(item[field] || '');
          })
        );
      }

      const chain = {
        sort(sortSpec) {
          const entries = Object.entries(sortSpec);
          rows.sort((a, b) => {
            for (const [field, dir] of entries) {
              const av = a[field] instanceof Date ? a[field].getTime() : a[field] || '';
              const bv = b[field] instanceof Date ? b[field].getTime() : b[field] || '';
              if (av < bv) return dir < 0 ? 1 : -1;
              if (av > bv) return dir < 0 ? -1 : 1;
            }
            return 0;
          });
          return chain;
        },
        limit(count) {
          rows = rows.slice(0, count);
          return chain;
        },
        async lean() {
          return rows;
        },
      };
      return chain;
    },
  };
}

async function requestJson(server, method, path, body = null) {
  const address = server.address();
  const url = `http://127.0.0.1:${address.port}${path}`;
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

describe('normalizeDictionaryEntries', () => {
  it('merges phonetics and parts of speech cleanly', () => {
    const normalized = normalizeDictionaryEntries([
      {
        word: 'Serendipity',
        phonetic: '/ˌsɛɹ.ənˈdɪp.ɪ.ti/',
        phonetics: [{ text: '/ˌsɛɹ.ənˈdɪp.ɪ.ti/', audio: 'https://example.com/a.mp3' }],
        meanings: [
          {
            partOfSpeech: 'noun',
            definitions: [{ definition: 'Finding valuable things by chance.', example: 'Pure serendipity.' }],
            synonyms: ['chance'],
          },
        ],
        sourceUrls: ['https://en.wiktionary.org/wiki/serendipity'],
      },
      {
        word: 'serendipity',
        meanings: [
          {
            partOfSpeech: 'noun',
            definitions: [{ definition: 'Luck in making fortunate discoveries.' }],
            synonyms: ['fortuity', 'chance'],
          },
        ],
      },
    ]);

    assert.equal(normalized.word, 'serendipity');
    assert.equal(normalized.phonetic, '/ˌsɛɹ.ənˈdɪp.ɪ.ti/');
    assert.equal(normalized.phonetics.length, 1);
    assert.equal(normalized.meanings.length, 1);
    assert.equal(normalized.meanings[0].definitions.length, 2);
    assert.deepEqual(normalized.meanings[0].synonyms, ['chance', 'fortuity']);
  });

  it('throws DictionaryNotFoundError on empty array', () => {
    assert.throws(() => normalizeDictionaryEntries([], 'xyz'), DictionaryNotFoundError);
  });
});

describe('Wordhaven API routes', () => {
  let server;
  let dbConnected;
  let dictionaryMock;
  let wordModel;

  beforeEach(async () => {
    dbConnected = true;
    wordModel = createInMemoryWordModel();
    dictionaryMock = {
      async lookupWord(word) {
        if (word === 'missingword') {
          throw new DictionaryNotFoundError(word);
        }
        if (word === 'upstreamfail') {
          throw new DictionaryUpstreamError('Upstream down');
        }
        return {
          word,
          phonetic: '/tɛst/',
          phonetics: [{ text: '/tɛst/', audio: '' }],
          origin: 'Latin',
          meanings: [
            {
              partOfSpeech: 'noun',
              definitions: [{ definition: `Meaning of ${word}`, example: `Use ${word} here.`, synonyms: [], antonyms: [] }],
              synonyms: ['sample'],
              antonyms: [],
            },
          ],
          sourceUrls: ['https://example.com'],
        };
      },
    };

    const app = createApp({
      WordModel: wordModel,
      dictionaryService: dictionaryMock,
      dbStatusProvider: () => ({
        status: dbConnected ? 'connected' : 'disconnected',
        connected: dbConnected,
        name: dbConnected ? 'wordhaven' : null,
      }),
    });

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('reports service and database status on GET /api/health', async () => {
    const res = await requestJson(server, 'GET', '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.status, 'ok');
    assert.equal(res.data.database.connected, true);

    dbConnected = false;
    const down = await requestJson(server, 'GET', '/api/health');
    assert.equal(down.status, 200);
    assert.equal(down.data.database.connected, false);
  });

  it('returns 503 for DB-backed routes when database is disconnected', async () => {
    dbConnected = false;
    const res = await requestJson(server, 'GET', '/api/recent');
    assert.equal(res.status, 503);
  });

  it('looks up words, records recent lookups, toggles saved state, and updates notes', async () => {
    const lookup1 = await requestJson(server, 'GET', '/api/words/Lucid');
    assert.equal(lookup1.status, 200);
    assert.equal(lookup1.data.word, 'lucid');
    assert.equal(lookup1.data.lookupCount, 1);
    assert.equal(lookup1.data.isSaved, false);

    const lookup2 = await requestJson(server, 'GET', '/api/words/lucid');
    assert.equal(lookup2.status, 200);
    assert.equal(lookup2.data.lookupCount, 2);

    const recent = await requestJson(server, 'GET', '/api/recent');
    assert.equal(recent.status, 200);
    assert.equal(recent.data.items.length, 1);
    assert.equal(recent.data.items[0].word, 'lucid');

    const saveOn = await requestJson(server, 'PUT', '/api/saved/lucid');
    assert.equal(saveOn.status, 200);
    assert.equal(saveOn.data.isSaved, true);

    const noteRes = await requestJson(server, 'PATCH', '/api/saved/lucid/note', {
      note: 'Clear and easy to understand.',
    });
    assert.equal(noteRes.status, 200);
    assert.equal(noteRes.data.note, 'Clear and easy to understand.');

    const savedList = await requestJson(server, 'GET', '/api/saved?q=clear');
    assert.equal(savedList.status, 200);
    assert.equal(savedList.data.items.length, 1);

    const saveOff = await requestJson(server, 'PUT', '/api/saved/lucid');
    assert.equal(saveOff.status, 200);
    assert.equal(saveOff.data.isSaved, false);

    const savedEmpty = await requestJson(server, 'GET', '/api/saved');
    assert.equal(savedEmpty.status, 200);
    assert.equal(savedEmpty.data.items.length, 0);
  });

  it('rejects invalid words with 400 and missing dictionary words with 404', async () => {
    const invalid = await requestJson(server, 'GET', '/api/words/12345');
    assert.equal(invalid.status, 400);

    const missing = await requestJson(server, 'GET', '/api/words/missingword');
    assert.equal(missing.status, 404);
  });

  it('surfaces explicit 502 error messages even when NODE_ENV=production', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const res = await requestJson(server, 'GET', '/api/words/upstreamfail');
      assert.equal(res.status, 502);
      assert.equal(res.data.error, 'Upstream down');
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});

describe('createDictionaryService fallbacks', () => {
  it('falls back to Wiktionary when primary dictionaryapi.dev returns 403', async () => {
    const service = createDictionaryService({
      fetchImpl: async (url) => {
        if (url.includes('dictionaryapi.dev')) {
          return { status: 403, ok: false };
        }
        if (url.includes('wiktionary.org')) {
          return {
            status: 200,
            ok: true,
            json: async () => ({
              en: [
                {
                  partOfSpeech: 'Noun',
                  definitions: [
                    {
                      definition: 'Finding <b>good</b> things by chance.',
                      parsedExamples: [{ example: 'Pure <i>serendipity</i>.' }],
                    },
                  ],
                },
              ],
            }),
          };
        }
        throw new Error(`Unexpected URL: ${url}`);
      },
    });

    const entry = await service.lookupWord('serendipity');
    assert.equal(entry.word, 'serendipity');
    assert.equal(entry.meanings[0].partOfSpeech, 'noun');
    assert.equal(entry.meanings[0].definitions[0].definition, 'Finding good things by chance.');
    assert.equal(entry.meanings[0].definitions[0].example, 'Pure serendipity.');
  });

  it('falls back to Datamuse when both primary and Wiktionary fail', async () => {
    const service = createDictionaryService({
      fetchImpl: async (url) => {
        if (url.includes('datamuse.com')) {
          return {
            status: 200,
            ok: true,
            json: async () => [
              {
                word: 'lucid',
                defs: ['adj\tClearly expressed and easy to understand.'],
              },
            ],
          };
        }
        return { status: 403, ok: false };
      },
    });

    const entry = await service.lookupWord('lucid');
    assert.equal(entry.word, 'lucid');
    assert.equal(entry.meanings[0].partOfSpeech, 'adjective');
    assert.equal(entry.meanings[0].definitions[0].definition, 'Clearly expressed and easy to understand.');
  });
});
