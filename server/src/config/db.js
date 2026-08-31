const mongoose = require('mongoose');

mongoose.set('strictQuery', true);

/**
 * Connects to MongoDB using MONGODB_URI from the environment.
 * The app is intentionally allowed to keep running in a degraded
 * "API up, DB down" state rather than crashing the process, but
 * server.js decides whether to hard-exit on initial connect failure.
 */
async function connectDB(uri) {
  if (!uri) {
    throw new Error('MONGODB_URI is not set. Copy .env.example to .env and configure it.');
  }

  mongoose.connection.on('connected', () => {
    console.log('[mongo] connected');
  });

  mongoose.connection.on('error', (err) => {
    console.error('[mongo] connection error:', err.message);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[mongo] disconnected');
  });

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 8000,
  });

  return mongoose.connection;
}

module.exports = { connectDB, mongoose };
