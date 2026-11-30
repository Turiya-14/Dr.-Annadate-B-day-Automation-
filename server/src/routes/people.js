// /api/people — list + search, add, edit, opt-out toggle, delete, export
import { Router } from 'express';
import { db } from '../db.js';
import { validatePerson } from '../lib/person.js';
import { toAsciiDigits } from '../lib/phone.js';

const router = Router();

const getPerson = db.prepare('SELECT * FROM people WHERE id = ?');

function int(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function isUniqueError(err) {
  return err?.code === 'SQLITE_CONSTRAINT_UNIQUE';
}

const DUPLICATE_MESSAGE = 'This person (same name + mobile) is already saved';

router.get('/', (req, res) => {
  const q = toAsciiDigits(String(req.query.q || '')).trim();
  const page = Math.max(1, int(req.query.page, 1));
  const pageSize = Math.min(200, Math.max(1, int(req.query.pageSize, 50)));
  const where = [];
  const params = {};

  if (q) {
    params.like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    const digits = q.replace(/\D/g, '');
    if (digits.length >= 3) {
      params.digits = `%${digits}%`;
      where.push("(name LIKE :like ESCAPE '\\' OR mobile LIKE :digits OR notes LIKE :like ESCAPE '\\')");
    } else {
      where.push("(name LIKE :like ESCAPE '\\' OR notes LIKE :like ESCAPE '\\')");
    }
  }
  if (req.query.status === 'opted_in') where.push('opted_in = 1');
  if (req.query.status === 'opted_out') where.push('opted_in = 0');
  const month = int(req.query.month, 0);
  if (month >= 1 && month <= 12) {
    where.push('dob_month = :month');
    params.month = month;
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  let orderSql = 'ORDER BY name COLLATE NOCASE';
  if (req.query.sort === 'recent') orderSql = 'ORDER BY id DESC';
  if (req.query.sort === 'birthday') orderSql = 'ORDER BY dob_month, dob_day, name COLLATE NOCASE';

  const total = db.prepare(`SELECT COUNT(*) AS n FROM people ${whereSql}`).get(params).n;
  const items = db
    .prepare(`SELECT * FROM people ${whereSql} ${orderSql} LIMIT :limit OFFSET :offset`)
    .all({ ...params, limit: pageSize, offset: (page - 1) * pageSize });

  res.json({ items, total, page, pageSize });
});

// CSV download of everyone (a handy backup you can open in Excel).
router.get('/export', (req, res) => {
  const rows = db.prepare('SELECT * FROM people ORDER BY name COLLATE NOCASE').all();
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['mobile', 'name', 'date', 'month', 'year', 'language', 'opted_in', 'notes'];
  const lines = rows.map((p) => [p.mobile, p.name, p.dob_day, p.dob_month, p.dob_year, p.language, p.opted_in, p.notes].map(esc).join(','));
  const csv = '﻿' + [header.join(','), ...lines].join('\r\n') + '\r\n'; // ﻿ so Excel shows Marathi correctly
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="birthdays-${stamp}.csv"`);
  res.send(csv);
});

router.get('/:id', (req, res) => {
  const person = getPerson.get(int(req.params.id, 0));
  if (!person) return res.status(404).json({ error: 'Person not found' });
  res.json(person);
});

router.post('/', (req, res) => {
  const check = validatePerson(req.body || {});
  if (!check.ok) return res.status(400).json({ error: check.errors.join('. '), errors: check.errors });
  try {
    const info = db
      .prepare(`INSERT INTO people (name, mobile, dob_day, dob_month, dob_year, language, opted_in, notes)
                VALUES (@name, @mobile, @dob_day, @dob_month, @dob_year, @language, @opted_in, @notes)`)
      .run(check.value);
    res.status(201).json(getPerson.get(info.lastInsertRowid));
  } catch (err) {
    if (isUniqueError(err)) return res.status(409).json({ error: DUPLICATE_MESSAGE });
    throw err;
  }
});

function update(req, res, partial) {
  const id = int(req.params.id, 0);
  if (!getPerson.get(id)) return res.status(404).json({ error: 'Person not found' });
  const check = validatePerson(req.body || {}, { partial });
  if (!check.ok) return res.status(400).json({ error: check.errors.join('. '), errors: check.errors });
  const fields = Object.keys(check.value);
  if (!fields.length) return res.status(400).json({ error: 'Nothing to update' });
  try {
    db.prepare(`UPDATE people SET ${fields.map((f) => `${f} = @${f}`).join(', ')} WHERE id = @id`).run({ ...check.value, id });
    res.json(getPerson.get(id));
  } catch (err) {
    if (isUniqueError(err)) return res.status(409).json({ error: DUPLICATE_MESSAGE });
    throw err;
  }
}

router.put('/:id', (req, res) => update(req, res, false)); // full edit
router.patch('/:id', (req, res) => update(req, res, true)); // e.g. { opted_in: 0 }

router.delete('/:id', (req, res) => {
  const info = db.prepare('DELETE FROM people WHERE id = ?').run(int(req.params.id, 0));
  if (!info.changes) return res.status(404).json({ error: 'Person not found' });
  res.json({ deleted: true });
});

// Delete EVERYONE (e.g. after testing with the sample file). Needs { confirm: "DELETE" }.
// The message log is kept.
router.delete('/', (req, res) => {
  if (req.body?.confirm !== 'DELETE') return res.status(400).json({ error: 'Type DELETE to confirm' });
  const info = db.prepare('DELETE FROM people').run();
  res.json({ deleted: info.changes });
});

export default router;
