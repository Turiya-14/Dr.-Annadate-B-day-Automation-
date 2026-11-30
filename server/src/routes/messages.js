// /api/messages — the message log (every send attempt, newest first)
import { Router } from 'express';
import { db } from '../db.js';
import { toAsciiDigits } from '../lib/phone.js';

const router = Router();

function int(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

router.get('/', (req, res) => {
  const page = Math.max(1, int(req.query.page, 1));
  const pageSize = Math.min(200, Math.max(1, int(req.query.pageSize, 50)));
  const where = [];
  const params = {};

  if (['sent', 'failed'].includes(req.query.status)) {
    where.push('status = :status');
    params.status = req.query.status;
  }
  if (['birthday', 'test'].includes(req.query.kind)) {
    where.push('kind = :kind');
    params.kind = req.query.kind;
  }
  if (req.query.mode === 'live') where.push('dry_run = 0');
  if (req.query.mode === 'dry_run') where.push('dry_run = 1');
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || ''))) {
    where.push('send_date = :date');
    params.date = req.query.date;
  }
  const q = toAsciiDigits(String(req.query.q || '')).trim();
  if (q) {
    params.like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    const digits = q.replace(/\D/g, '');
    params.digits = digits.length >= 3 ? `%${digits}%` : '\u0000';
    where.push("(name LIKE :like ESCAPE '\\' OR mobile LIKE :digits)");
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS n FROM messages ${whereSql}`).get(params).n;
  const items = db
    .prepare(`SELECT * FROM messages ${whereSql} ORDER BY id DESC LIMIT :limit OFFSET :offset`)
    .all({ ...params, limit: pageSize, offset: (page - 1) * pageSize });
  res.json({ items, total, page, pageSize });
});

export default router;
