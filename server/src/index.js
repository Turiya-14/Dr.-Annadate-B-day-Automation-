// ---------------------------------------------------------------------------
// index.js — START HERE. `npm start` runs this file:
//   1. checks the settings in .env
//   2. makes sure the admin login exists
//   3. starts the web server
//   4. starts the 08:00 daily scheduler
// ---------------------------------------------------------------------------
import { config, assertConfig, turiyaConfigured } from './config.js';
import { db } from './db.js';
import { ensureAdmin } from './auth.js';
import { createApp } from './app.js';
import { startScheduler, stopScheduler } from './scheduler.js';

try {
  assertConfig();
  ensureAdmin();
} catch (err) {
  console.error(`\n${err.message}\n`);
  process.exit(1);
}

const app = createApp();
const server = app.listen(config.port, config.host, () => {
  console.log(`[server] running on http://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.port}`);
  if (config.dryRun) {
    console.log('[server] DRY_RUN is ON — messages are only logged, nothing is sent to WhatsApp.');
  } else if (!turiyaConfigured()) {
    console.warn('[server] WARNING: DRY_RUN is off but Turiya settings are missing in .env — sends will fail.');
  } else {
    console.log('[server] LIVE mode — real WhatsApp messages will be sent.');
  }
  startScheduler();
});

function shutdown(signal) {
  console.log(`[server] ${signal} received, shutting down…`);
  stopScheduler();
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
