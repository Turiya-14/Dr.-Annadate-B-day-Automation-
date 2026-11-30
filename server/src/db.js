// ---------------------------------------------------------------------------
// db.js — opens the SQLite database file and creates the tables.
//
// SQLite = the whole database is ONE file (server/data/birthday.db).
// Back up that file and you have backed up everything.
// ---------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { config } from './config.js';

// Each entry is one "migration". They run once, in order. To change the
// database later, ADD a new entry at the end — never edit an old one.
const migrations = [
  // 1 — first version of the database
  `
  CREATE TABLE people (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    mobile      TEXT    NOT NULL,                       -- always 91XXXXXXXXXX
    dob_day     INTEGER NOT NULL CHECK (dob_day BETWEEN 1 AND 31),
    dob_month   INTEGER NOT NULL CHECK (dob_month BETWEEN 1 AND 12),
    dob_year    INTEGER,                                -- optional
    language    TEXT    NOT NULL DEFAULT 'mr',
    opted_in    INTEGER NOT NULL DEFAULT 1 CHECK (opted_in IN (0, 1)),
    notes       TEXT,
    created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  -- The same mobile can belong to 2 people (e.g. siblings sharing a parent's phone),
  -- so a "duplicate" means: same mobile AND same name.
  CREATE UNIQUE INDEX idx_people_mobile_name ON people (mobile, lower(name));
  CREATE INDEX idx_people_birthday ON people (dob_month, dob_day);

  CREATE TABLE messages (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    person_id    INTEGER REFERENCES people(id) ON DELETE SET NULL,
    name         TEXT,                                  -- copy of the name, kept even if the person is deleted
    mobile       TEXT    NOT NULL,
    template     TEXT    NOT NULL,
    kind         TEXT    NOT NULL DEFAULT 'birthday' CHECK (kind IN ('birthday', 'test')),
    status       TEXT    NOT NULL CHECK (status IN ('sent', 'failed')),
    dry_run      INTEGER NOT NULL DEFAULT 0,            -- 1 = DRY_RUN mode, nothing really sent
    api_response TEXT,
    send_date    TEXT    NOT NULL,                      -- India date (YYYY-MM-DD) the message belongs to
    sent_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE INDEX idx_messages_send_date   ON messages (send_date);
  CREATE INDEX idx_messages_person_date ON messages (person_id, send_date);

  CREATE TABLE admin (
    id            INTEGER PRIMARY KEY CHECK (id = 1),  -- only ever one admin
    username      TEXT    NOT NULL,
    password_hash TEXT    NOT NULL,
    token_version INTEGER NOT NULL DEFAULT 0,            -- bumped on password change = logs out old sessions
    updated_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  CREATE TABLE job_runs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    run_date    TEXT    NOT NULL,                       -- India date
    trigger     TEXT    NOT NULL,                       -- schedule | catch-up | manual
    dry_run     INTEGER NOT NULL,
    started_at  TEXT    NOT NULL,
    finished_at TEXT,
    total       INTEGER NOT NULL DEFAULT 0,
    sent        INTEGER NOT NULL DEFAULT 0,
    failed      INTEGER NOT NULL DEFAULT 0,
    skipped     INTEGER NOT NULL DEFAULT 0,
    error       TEXT
  );
  CREATE INDEX idx_job_runs_date ON job_runs (run_date);
  `,
];

function migrate(db) {
  const current = db.pragma('user_version', { simple: true });
  for (let i = current; i < migrations.length; i++) {
    db.transaction(() => {
      db.exec(migrations[i]);
      db.pragma(`user_version = ${i + 1}`);
    })();
    console.log(`[db] applied migration ${i + 1}`);
  }
}

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new Database(config.dbPath);
db.pragma('journal_mode = WAL'); // faster + safe when reading while writing
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');
migrate(db);

export function nowIso() {
  return new Date().toISOString();
}
