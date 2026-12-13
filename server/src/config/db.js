import mongoose from 'mongoose';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export function getDatabaseStatus() {
  const readyState = mongoose.connection.readyState;
  const status = READY_STATE_LABELS[readyState] || 'unknown';
  return {
    status,
    connected: readyState === 1,
    name: mongoose.connection.name || null,
  };
}

export async function connectToDatabase(uri) {
  if (!uri) {
    throw new Error('MONGODB_URI is not configured.');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
  });

  return mongoose.connection;
}
