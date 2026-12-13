import path from 'node:path';
import { env } from './config/env.js';
import { connectToDatabase, getDatabaseStatus } from './config/db.js';
import { createDictionaryService } from './services/dictionaryService.js';
import { createApp } from './app.js';

async function start() {
  const dictionaryService = createDictionaryService({
    baseUrl: env.dictionaryApiBase,
  });

  const clientDistDir =
    env.nodeEnv === 'production' ? path.join(env.rootDir, 'client', 'dist') : null;

  const app = createApp({
    dictionaryService,
    dbStatusProvider: getDatabaseStatus,
    clientDistDir,
  });

  const server = app.listen(env.port, () => {
    console.log(`[wordhaven] API listening on http://localhost:${env.port}`);
  });

  connectToDatabase(env.mongodbUri)
    .then(() => {
      console.log('[wordhaven] Connected to MongoDB');
    })
    .catch((error) => {
      console.warn(
        `[wordhaven] Initial MongoDB connection failed (${error.message}). Server is running and reporting database status on /api/health.`
      );
    });

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
