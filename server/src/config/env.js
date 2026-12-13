import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..', '..');

dotenv.config({ path: path.join(rootDir, '.env') });

export const env = {
  port: Number.parseInt(process.env.PORT || '5000', 10) || 5000,
  mongodbUri: (process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/wordhaven').trim(),
  dictionaryApiBase:
    (process.env.DICTIONARY_API_BASE || 'https://api.dictionaryapi.dev/api/v2/entries/en').replace(
      /\/+$/,
      ''
    ),
  nodeEnv: process.env.NODE_ENV || 'development',
  rootDir,
};
