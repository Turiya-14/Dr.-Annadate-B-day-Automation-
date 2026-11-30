// ---------------------------------------------------------------------------
// birthdays.js — finds today's birthdays and sends the wishes.
//
// Rules:
//  • only people with opted_in = 1
//  • nobody gets two birthday messages on the same day (even if "Send now"
//    is pressed many times, or the server restarts)
//  • 29 Feb birthdays are wished on 28 Feb in non-leap years
//  • a FAILED send does not count — pressing "Send now" retries it
// ---------------------------------------------------------------------------
import { db, nowIso } from '../db.js';
import { config } from '../config.js';
import { nowInIndia, toYmd, birthdayKeysFor } from '../lib/dates.js';
import { sendBirthdayTemplate } from './turiya.js';

const insertMessage = db.prepare(`
  INSERT INTO messages (person_id, name, mobile, template, kind, status, dry_run, api_response, send_date)
  VALUES (@person_id, @name, @mobile, @template, @kind, @status, @dry_run, @api_response, @send_date)
`);
const getMessage = db.prepare('SELECT * FROM messages WHERE id = ?');
const getPerson = db.prepare('SELECT * FROM people WHERE id = ?');
// In DRY_RUN mode only dry-run messages count as "already sent", and in live mode
// only real ones — so tomorrow's switch to live mode is not blocked by today's tests.
const alreadyWished = db.prepare(`
  SELECT id FROM messages
  WHERE person_id = ? AND send_date = ? AND kind = 'birthday' AND status = 'sent' AND dry_run = ?
  LIMIT 1
`);

/** Saves one send attempt in the message log. */
export function logMessage({ personId = null, name, mobile, kind, result, sendDate }) {
  const info = insertMessage.run({
    person_id: personId,
    name,
    mobile,
    template: config.turiya.templateName,
    kind,
    status: result.ok ? 'sent' : 'failed',
    dry_run: result.dryRun ? 1 : 0,
    api_response: typeof result.response === 'string' ? result.response : JSON.stringify(result.response),
    send_date: sendDate,
  });
  return getMessage.get(info.lastInsertRowid);
}

/** Everyone whose birthday is celebrated on `date` ({year, month, day}). */
export function peopleWithBirthdayOn(date, { onlyOptedIn = true } = {}) {
  const keys = birthdayKeysFor(date);
  const where = keys.map(() => '(dob_day = ? AND dob_month = ?)').join(' OR ');
  const params = keys.flatMap((k) => [k.day, k.month]);
  return db
    .prepare(`SELECT * FROM people WHERE (${where}) ${onlyOptedIn ? 'AND opted_in = 1' : ''} ORDER BY name COLLATE NOCASE`)
    .all(...params);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let current = null; // the run in progress (only one at a time)

export function getJobStatus() {
  const last = db.prepare('SELECT * FROM job_runs WHERE finished_at IS NOT NULL ORDER BY id DESC LIMIT 1').get() || null;
  return { running: Boolean(current), current: current ? { ...current } : null, last };
}

/**
 * Sends today's birthday wishes.
 * @param trigger 'schedule' (08:00 every day) | 'catch-up' (server was down at 08:00) | 'manual' (Send now button)
 */
export async function runBirthdayJob(trigger = 'manual') {
  if (current) return { alreadyRunning: true, ...current };

  const today = nowInIndia();
  const runDate = toYmd(today);
  const dryRun = config.dryRun ? 1 : 0;
  const people = peopleWithBirthdayOn(today);

  const runId = db
    .prepare('INSERT INTO job_runs (run_date, trigger, dry_run, started_at, total) VALUES (?, ?, ?, ?, ?)')
    .run(runDate, trigger, dryRun, nowIso(), people.length).lastInsertRowid;

  current = { runId, trigger, runDate, dryRun: Boolean(dryRun), startedAt: nowIso(), total: people.length, done: 0, sent: 0, failed: 0, skipped: 0 };
  console.log(`[job] ${trigger} run for ${runDate}: ${people.length} birthday(s)${dryRun ? ' [DRY_RUN]' : ''}`);

  let error = null;
  try {
    for (const person of people) {
      // Re-read the person: they may have been opted out or deleted a moment ago.
      const fresh = getPerson.get(person.id);
      if (!fresh || !fresh.opted_in || alreadyWished.get(person.id, runDate, dryRun)) {
        current.skipped++;
        current.done++;
        continue;
      }

      const result = await sendBirthdayTemplate({ to: fresh.mobile, name: fresh.name });
      logMessage({ personId: fresh.id, name: fresh.name, mobile: fresh.mobile, kind: 'birthday', result, sendDate: runDate });
      if (result.ok) current.sent++;
      else current.failed++;
      current.done++;

      if (config.sendDelayMs > 0 && current.done < people.length) await sleep(config.sendDelayMs);
    }
  } catch (err) {
    error = err.message;
    console.error('[job] run crashed:', err);
  } finally {
    db.prepare('UPDATE job_runs SET finished_at = ?, sent = ?, failed = ?, skipped = ?, error = ? WHERE id = ?').run(
      nowIso(), current.sent, current.failed, current.skipped, error, runId,
    );
    console.log(`[job] finished: ${current.sent} sent, ${current.failed} failed, ${current.skipped} skipped`);
    current = null;
  }
  return db.prepare('SELECT * FROM job_runs WHERE id = ?').get(runId);
}

/** Starts a run in the background (used by the "Send now" button so the phone doesn't wait). */
export function startBirthdayJob(trigger = 'manual') {
  if (current) return { started: false, alreadyRunning: true };
  runBirthdayJob(trigger).catch((err) => console.error('[job] failed:', err));
  return { started: true };
}

/** Marks runs that were cut off by a server crash/restart. */
export function markInterruptedRuns() {
  db.prepare("UPDATE job_runs SET finished_at = ?, error = 'Interrupted — the server stopped during this run' WHERE finished_at IS NULL").run(nowIso());
}
