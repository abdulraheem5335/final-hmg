const env = require('./src/config/env');
const { connectDB } = require('./src/config/db');
const app = require('./src/app');

let server;

async function start() {
  try {
    await connectDB(env.mongoUri);
  } catch (err) {
    console.error('[startup] Could not connect to MongoDB:', err.message);
    console.error('[startup] Check MONGODB_URI in your .env file. Exiting.');
    process.exit(1);
  }

  server = app.listen(env.port, () => {
    console.log(`[startup] HMG by Salman API + site running on http://localhost:${env.port}`);
    console.log(`[startup] Public site:      http://localhost:${env.port}/`);
    console.log(`[startup] Admin dashboard:  http://localhost:${env.port}/admin/login.html`);
    console.log(`[startup] Environment:      ${env.nodeEnv}`);
  });
}

function shutdown(signal) {
  console.log(`\n[shutdown] Received ${signal}, closing gracefully...`);
  if (server) {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000).unref();
  } else {
    process.exit(0);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  console.error('[fatal] Unhandled promise rejection:', reason);
});

start();
