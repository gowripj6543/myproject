import express from 'express';
import { DictionaryUpstreamError } from '../services/dictionaryService.js';

const WORD_PATTERN = /^[a-z]+(?:[ '-][a-z]+)*$/i;

function normalizeWordParam(raw) {
  const word = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!word || word.length > 64 || !WORD_PATTERN.test(word)) {
    return null;
  }
  return word;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function serializeWord(doc) {
  if (!doc) return null;
  return {
    word: doc.word,
    phonetic: doc.phonetic || '',
    phonetics: (doc.phonetics || []).map((p) => ({
      text: p.text || '',
      audio: p.audio || '',
    })),
    origin: doc.origin || '',
    meanings: (doc.meanings || []).map((m) => ({
      partOfSpeech: m.partOfSpeech || '',
      definitions: (m.definitions || []).map((d) => ({
        definition: d.definition,
        example: d.example || '',
        synonyms: d.synonyms || [],
        antonyms: d.antonyms || [],
      })),
      synonyms: m.synonyms || [],
      antonyms: m.antonyms || [],
    })),
    sourceUrls: doc.sourceUrls || [],
    lookupCount: doc.lookupCount ?? 1,
    lastLookedUpAt: doc.lastLookedUpAt || null,
    isSaved: Boolean(doc.isSaved),
    savedAt: doc.savedAt || null,
    note: doc.note || '',
  };
}

export function createApiRouter({ WordModel, dictionaryService, getDatabaseStatus }) {
  const router = express.Router();

  function requireDatabase(req, res, next) {
    const db = getDatabaseStatus();
    if (!db.connected) {
      return res.status(503).json({
        error: 'Database is disconnected. Check MONGODB_URI and ensure MongoDB is running.',
        database: db,
      });
    }
    return next();
  }

  router.get('/health', (req, res) => {
    const database = getDatabaseStatus();
    res.json({
      status: 'ok',
      service: 'wordhaven-api',
      database,
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/words/:word', requireDatabase, async (req, res, next) => {
    try {
      const word = normalizeWordParam(req.params.word);
      if (!word) {
        return res.status(400).json({ error: 'Please enter a valid English word (letters, hyphens, or apostrophes).' });
      }

      let entry;
      let cached = false;
      try {
        entry = await dictionaryService.lookupWord(word);
      } catch (err) {
        if (err instanceof DictionaryUpstreamError) {
          const existing = await WordModel.findOne({ word });
          if (existing) {
            existing.lookupCount = (existing.lookupCount || 0) + 1;
            existing.lastLookedUpAt = new Date();
            await existing.save();
            return res.json({ ...serializeWord(existing), cached: true });
          }
        }
        throw err;
      }

      const canonicalWord = normalizeWordParam(entry.word) || word;
      const now = new Date();
      const doc = await WordModel.findOneAndUpdate(
        { word: canonicalWord },
        {
          $set: {
            word: canonicalWord,
            phonetic: entry.phonetic,
            phonetics: entry.phonetics,
            origin: entry.origin,
            meanings: entry.meanings,
            sourceUrls: entry.sourceUrls,
            lastLookedUpAt: now,
          },
          $inc: { lookupCount: 1 },
          $setOnInsert: {
            isSaved: false,
            savedAt: null,
            note: '',
          },
        },
        {
          upsert: true,
          new: true,
          setDefaultsOnInsert: true,
        }
      );

      return res.json({ ...serializeWord(doc), cached });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/recent', requireDatabase, async (req, res, next) => {
    try {
      const parsedLimit = Number.parseInt(String(req.query.limit || '20'), 10);
      const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 50) : 20;

      const docs = await WordModel.find().sort({ lastLookedUpAt: -1 }).limit(limit).lean();
      return res.json({
        items: docs.map(serializeWord),
      });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/saved', requireDatabase, async (req, res, next) => {
    try {
      const search = String(req.query.q || '').trim();
      const sortMode = req.query.sort === 'alpha' ? 'alpha' : 'recent';

      const filter = { isSaved: true };
      if (search) {
        const regex = new RegExp(escapeRegex(search), 'i');
        filter.$or = [{ word: regex }, { note: regex }];
      }

      const sort = sortMode === 'alpha' ? { word: 1 } : { savedAt: -1, word: 1 };
      const docs = await WordModel.find(filter).sort(sort).lean();

      return res.json({
        items: docs.map(serializeWord),
      });
    } catch (error) {
      return next(error);
    }
  });

  router.put('/saved/:word', requireDatabase, async (req, res, next) => {
    try {
      const word = normalizeWordParam(req.params.word);
      if (!word) {
        return res.status(400).json({ error: 'Please provide a valid word.' });
      }

      let doc = await WordModel.findOne({ word });
      if (!doc) {
        const entry = await dictionaryService.lookupWord(word);
        const canonicalWord = normalizeWordParam(entry.word) || word;
        const now = new Date();
        doc = await WordModel.findOneAndUpdate(
          { word: canonicalWord },
          {
            $set: {
              word: canonicalWord,
              phonetic: entry.phonetic,
              phonetics: entry.phonetics,
              origin: entry.origin,
              meanings: entry.meanings,
              sourceUrls: entry.sourceUrls,
              isSaved: true,
              savedAt: now,
              lastLookedUpAt: now,
            },
            $inc: { lookupCount: 1 },
            $setOnInsert: { note: '' },
          },
          {
            upsert: true,
            new: true,
            setDefaultsOnInsert: true,
          }
        );
        return res.json(serializeWord(doc));
      }

      doc.isSaved = !doc.isSaved;
      doc.savedAt = doc.isSaved ? new Date() : null;
      await doc.save();

      return res.json(serializeWord(doc));
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/saved/:word/note', requireDatabase, async (req, res, next) => {
    try {
      const word = normalizeWordParam(req.params.word);
      if (!word) {
        return res.status(400).json({ error: 'Please provide a valid word.' });
      }
      if (typeof req.body?.note !== 'string') {
        return res.status(400).json({ error: 'Field "note" must be a string.' });
      }

      const note = req.body.note.trim().slice(0, 1000);
      const doc = await WordModel.findOneAndUpdate(
        { word },
        { $set: { note } },
        { new: true }
      );

      if (!doc) {
        return res.status(404).json({ error: `Word "${word}" has not been recorded yet.` });
      }

      return res.json(serializeWord(doc));
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
