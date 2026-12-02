// Dashboard, stats, "Send now", and the test message.
//   GET  /api/dashboard      today's birthdays + next 7 days + today's counts
//   GET  /api/stats          totals
//   POST /api/run-today-now  send today's wishes now (runs in the background)
//   GET  /api/run-status     progress of that run
//   POST /api/send-test      send the template to one number
import { Router } from 'express';
import { db } from '../db.js';
import { config, turiyaConfigured } from '../config.js';
import { nowInIndia, toYmd, addDays, ageOn } from '../lib/dates.js';
import { normalizeMobile } from '../lib/phone.js';
import { cleanName } from '../lib/person.js';
import { sendBirthdayTemplate } from '../services/turiya.js';
import { peopleWithBirthdayOn, getJobStatus, startBirthdayJob, logMessage } from '../services/birthdays.js';
import { nextRun } from '../scheduler.js';

const router = Router();

// The best result for one person today: a successful send wins over failures.
const todaysMessageFor = db.prepare(`
  SELECT id, status, sent_at, api_response FROM messages
  WHERE person_id = ? AND send_date = ? AND kind = 'birthday' AND dry_run = ?
  ORDER BY (status = 'sent') DESC, id DESC
  LIMIT 1
`);

router.get('/dashboard', (req, res) => {
  const today = nowInIndia();
  const todayYmd = toYmd(today);
  const dryRun = config.dryRun ? 1 : 0;

  const todayPeople = peopleWithBirthdayOn(today, { onlyOptedIn: false }).map((p) => {
    const msg = todaysMessageFor.get(p.id, todayYmd, dryRun);
    return { ...p, age: ageOn(p.dob_year, today), message_status: msg?.status || null, message_at: msg?.sent_at || null };
  });

  const upcoming = [];
  for (let i = 1; i <= 7; i++) {
    const date = addDays(today, i);
    const people = peopleWithBirthdayOn(date, { onlyOptedIn: false }).map((p) => ({ ...p, age: ageOn(p.dob_year, date) }));
    upcoming.push({ date: toYmd(date), people });
  }

  const wishable = todayPeople.filter((p) => p.opted_in);
  res.json({
    date: todayYmd,
    dryRun: config.dryRun,
    turiyaConfigured: turiyaConfigured(),
    sendTime: config.sendTime.label,
    nextRun: nextRun(),
    counts: {
      today: wishable.length,
      sent: wishable.filter((p) => p.message_status === 'sent').length,
      failed: wishable.filter((p) => p.message_status === 'failed').length,
      pending: wishable.filter((p) => !p.message_status).length,
      optedOut: todayPeople.length - wishable.length,
    },
    today: todayPeople,
    upcoming,
    job: getJobStatus(),
  });
});

router.get('/stats', (req, res) => {
  const today = nowInIndia();
  const todayYmd = toYmd(today);
  const people = db.prepare('SELECT COUNT(*) AS total, COALESCE(SUM(opted_in), 0) AS optedIn FROM people').get();
  const byStatus = (where, ...params) =>
    Object.fromEntries(
      db.prepare(`SELECT status, COUNT(*) AS n FROM messages WHERE ${where} GROUP BY status`).all(...params).map((r) => [r.status, r.n]),
    );
  const todayCounts = byStatus("send_date = ? AND kind = 'birthday' AND dry_run = ?", todayYmd, config.dryRun ? 1 : 0);
  const allTime = byStatus("kind = 'birthday' AND dry_run = 0");
  const byMonth = db.prepare('SELECT dob_month AS month, COUNT(*) AS n FROM people GROUP BY dob_month ORDER BY dob_month').all();

  res.json({
    date: todayYmd,
    dryRun: config.dryRun,
    people: { total: people.total, optedIn: people.optedIn, optedOut: people.total - people.optedIn },
    today: {
      birthdays: peopleWithBirthdayOn(today).length,
      sent: todayCounts.sent || 0,
      failed: todayCounts.failed || 0,
    },
    allTime: { sent: allTime.sent || 0, failed: allTime.failed || 0 },
    birthdaysByMonth: byMonth,
    job: getJobStatus(),
  });
});

router.post('/run-today-now', (req, res) => {
  const result = startBirthdayJob('manual');
  res.status(result.started ? 202 : 409).json({
    ...result,
    message: result.started ? "Sending today's wishes…" : 'A run is already in progress',
    status: getJobStatus(),
  });
});

router.get('/run-status', (req, res) => {
  res.json(getJobStatus());
});

router.post('/send-test', async (req, res) => {
  const mobileCheck = normalizeMobile(req.body?.mobile);
  if (!mobileCheck.ok) return res.status(400).json({ error: mobileCheck.error });
  const name = cleanName(req.body?.name) || 'Test';
  // "Send for real" switch in Settings: one real message even while DRY_RUN is on.
  const forceLive = req.body?.forceLive === true;

  const result = await sendBirthdayTemplate({ to: mobileCheck.mobile, name, forceLive });
  const message = logMessage({
    personId: null,
    name,
    mobile: mobileCheck.mobile,
    kind: 'test',
    result,
    sendDate: toYmd(nowInIndia()),
  });
  res.status(result.ok ? 200 : 502).json({ ok: result.ok, dryRun: result.dryRun, response: result.response, message });
});

export default router;
