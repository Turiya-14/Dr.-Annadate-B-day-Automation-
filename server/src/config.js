// ---------------------------------------------------------------------------
// config.js — reads every setting from server/.env (secrets NEVER live in code)
// ---------------------------------------------------------------------------
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, '..');
export const PROJECT_ROOT = path.resolve(SERVER_ROOT, '..');

// Load server/.env no matter which folder the app is started from.
// Values already set in the real environment win over the file.
dotenv.config({ path: path.join(SERVER_ROOT, '.env'), quiet: true });

const env = process.env;

function bool(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
}

function int(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function parseSendTime(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || '08:00').trim());
  if (!match) throw new Error(`SEND_TIME must look like 08:00 (got "${value}")`);
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) throw new Error(`SEND_TIME is not a valid time: "${value}"`);
  return { hour, minute, label: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` };
}

function resolveFromServer(p) {
  return path.isAbsolute(p) ? p : path.resolve(SERVER_ROOT, p);
}

export const config = {
  nodeEnv: env.NODE_ENV || 'development',
  port: int(env.PORT, 3000),
  // 0.0.0.0 = reachable from your phone on the same Wi-Fi while testing.
  // On the VPS set HOST=127.0.0.1 so only nginx can reach the app.
  host: env.HOST || '0.0.0.0',

  jwtSecret: env.JWT_SECRET || '',
  jwtExpiresIn: env.JWT_EXPIRES_IN || '30d',

  adminUsername: (env.ADMIN_USERNAME || 'admin').trim(),
  // Only used the very first time the app starts (to create the admin login).
  adminPassword: env.ADMIN_PASSWORD || '',

  dbPath: resolveFromServer(env.DB_PATH || 'data/birthday.db'),
  clientDist: resolveFromServer(env.CLIENT_DIST || '../client/dist'),

  // Safety first: the app only REALLY sends when DRY_RUN=false is written explicitly.
  dryRun: bool(env.DRY_RUN, true),

  turiya: {
    baseUrl: (env.TURIYA_BASE_URL || '').trim().replace(/\/+$/, ''),
    apiKey: (env.TURIYA_API_KEY || '').trim(),
    wabaNumber: (env.WABA_NUMBER || '').trim(),
    templateName: (env.TEMPLATE_NAME || 'mar_birthday').trim(),
    templateLang: (env.TEMPLATE_LANG || 'mr').trim(),
    timeoutMs: int(env.TURIYA_TIMEOUT_MS, 20000),
  },

  sendTime: parseSendTime(env.SEND_TIME),
  // Small pause between two WhatsApp messages so the API is not flooded.
  sendDelayMs: int(env.SEND_DELAY_MS, 1000),
  // If the server was down at send time, it catches up on start — but never after this hour (IST).
  catchUpUntilHour: int(env.CATCH_UP_UNTIL_HOUR, 21),
  enableScheduler: bool(env.ENABLE_SCHEDULER, true),
};

export function assertConfig() {
  const problems = [];
  if (!config.jwtSecret || config.jwtSecret.length < 32 || config.jwtSecret.startsWith('change-me')) {
    problems.push('JWT_SECRET must be a long random string (at least 32 characters). See README → "Create your .env".');
  }
  if (problems.length) {
    const err = new Error('Configuration problem:\n - ' + problems.join('\n - '));
    err.isConfigError = true;
    throw err;
  }
}

export function turiyaConfigured() {
  const t = config.turiya;
  return Boolean(t.baseUrl && t.apiKey && t.wabaNumber && t.templateName && t.templateLang);
}
