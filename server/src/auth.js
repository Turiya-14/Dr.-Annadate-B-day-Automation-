// ---------------------------------------------------------------------------
// auth.js — the single admin login.
//
// • The password is stored only as a bcrypt HASH (a one-way scramble).
// • Logging in returns a JWT "token". The app sends it with every request.
// • Changing the password logs out every phone that was logged in.
// ---------------------------------------------------------------------------
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { db, nowIso } from './db.js';
import { config } from './config.js';

const BCRYPT_ROUNDS = 12;
export const MIN_PASSWORD_LENGTH = 8;

const getAdmin = db.prepare('SELECT * FROM admin WHERE id = 1');
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

/** Creates the admin user the first time the app starts (from ADMIN_PASSWORD in .env). */
export function ensureAdmin() {
  if (getAdmin.get()) return;
  if (!config.adminPassword || config.adminPassword.length < MIN_PASSWORD_LENGTH) {
    const err = new Error(
      `No admin user yet. Put ADMIN_PASSWORD (at least ${MIN_PASSWORD_LENGTH} characters) in server/.env and start again.`,
    );
    err.isConfigError = true;
    throw err;
  }
  db.prepare('INSERT INTO admin (id, username, password_hash) VALUES (1, ?, ?)').run(
    config.adminUsername,
    bcrypt.hashSync(config.adminPassword, BCRYPT_ROUNDS),
  );
  console.log(`[auth] admin user "${config.adminUsername}" created. You can now remove ADMIN_PASSWORD from .env.`);
}

export function setPassword(newPassword, username) {
  const admin = getAdmin.get();
  const hash = bcrypt.hashSync(newPassword, BCRYPT_ROUNDS);
  if (!admin) {
    db.prepare('INSERT INTO admin (id, username, password_hash) VALUES (1, ?, ?)').run(username || config.adminUsername, hash);
  } else {
    db.prepare(
      'UPDATE admin SET password_hash = ?, username = COALESCE(?, username), token_version = token_version + 1, updated_at = ? WHERE id = 1',
    ).run(hash, username || null, nowIso());
  }
  return getAdmin.get();
}

function signToken(admin) {
  return jwt.sign({ sub: admin.username, tv: admin.token_version }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

export function login(username, password) {
  const admin = getAdmin.get();
  const userOk = admin && String(username || '').trim().toLowerCase() === admin.username.toLowerCase();
  // Always run bcrypt (even for a wrong username) so the reply time gives nothing away.
  const passOk = bcrypt.compareSync(String(password || ''), admin?.password_hash || DUMMY_HASH);
  if (!userOk || !passOk) return null;
  return { token: signToken(admin), username: admin.username };
}

export function changePassword(currentPassword, newPassword) {
  const admin = getAdmin.get();
  if (!bcrypt.compareSync(String(currentPassword || ''), admin.password_hash)) {
    return { ok: false, error: 'Current password is wrong' };
  }
  if (String(newPassword || '').length < MIN_PASSWORD_LENGTH) {
    return { ok: false, error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters` };
  }
  const updated = setPassword(String(newPassword));
  return { ok: true, token: signToken(updated), username: updated.username };
}

/** Express middleware: lets the request through only with a valid token. */
export function requireAuth(req, res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Please log in' });
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const admin = getAdmin.get();
    if (!admin || payload.tv !== admin.token_version) {
      return res.status(401).json({ error: 'Session expired, please log in again' });
    }
    req.user = { username: admin.username };
    return next();
  } catch {
    return res.status(401).json({ error: 'Session expired, please log in again' });
  }
}
