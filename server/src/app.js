import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { Word } from './models/Word.js';
import { getDatabaseStatus } from './config/db.js';
import { createDictionaryService } from './services/dictionaryService.js';
import { createApiRouter } from './routes/api.js';

export function createApp({
  WordModel = Word,
  dictionaryService = createDictionaryService(),
  dbStatusProvider = getDatabaseStatus,
  clientDistDir = null,
} = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.use(
    '/api',
    createApiRouter({
      WordModel,
      dictionaryService,
      getDatabaseStatus: dbStatusProvider,
    })
  );

  app.use('/api', (req, res) => {
    res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
  });

  if (clientDistDir && fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res) => {
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  app.use((err, req, res, _next) => {
    const statusCode = err.statusCode || 500;
    const isUnexpectedServerError = statusCode >= 500 && !err.statusCode;
    const message =
      isUnexpectedServerError && process.env.NODE_ENV === 'production'
        ? 'Internal server error.'
        : err.message || 'Internal server error.';
    if (statusCode >= 500) {
      console.error('[wordhaven-api]', err);
    }
    res.status(statusCode).json({ error: message });
  });

  return app;
}
