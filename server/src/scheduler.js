// ---------------------------------------------------------------------------
// scheduler.js — the "alarm clock": runs the birthday job every day at
// SEND_TIME (default 08:00) India time, using node-cron.
//
// If the server was off at 08:00 (restart, deploy, power cut), it "catches up"
// when it starts again — but only until CATCH_UP_UNTIL_HOUR (default 21:00),
// so nobody gets a wish late at night.
// ---------------------------------------------------------------------------
import cron from 'node-cron';
import { db } from './db.js';
import { config } from './config.js';
import { TZ, nowInIndia, toYmd } from './lib/dates.js';
import { runBirthdayJob, markInterruptedRuns, getJobStatus } from './services/birthdays.js';

let task = null;
const CHECK_EVERY_MS = 15 * 60 * 1000; // how often we look for a missed daily run

export function startScheduler() {
  if (!config.enableScheduler) {
    console.log('[scheduler] disabled (ENABLE_SCHEDULER=false)');
    return;
  }
  markInterruptedRuns();

  const { hour, minute, label } = config.sendTime;
  task = cron.schedule(
    `${minute} ${hour} * * *`,
    () => {
      runBirthdayJob('schedule').catch((err) => console.error('[scheduler] run failed:', err));
    },
    { timezone: TZ, name: 'daily-birthday-wishes' },
  );
  console.log(`[scheduler] birthday wishes will go out every day at ${label} (${TZ}). Next run: ${nextRunText()}`);

  // Give the server a few seconds to finish starting, then check for a missed run.
  setTimeout(catchUpIfMissed, 5000).unref();
  // Also re-check every 15 minutes: if the computer was asleep at SEND_TIME (the alarm
  // never rang), the wishes still go out as soon as it is awake — until CATCH_UP_UNTIL_HOUR.
  setInterval(catchUpIfMissed, CHECK_EVERY_MS).unref();
}

export function catchUpIfMissed(now = nowInIndia()) {
  if (getJobStatus().running) return false;
  const minutesNow = now.hour * 60 + now.minute;
  const sendAt = config.sendTime.hour * 60 + config.sendTime.minute;
  if (minutesNow < sendAt || now.hour >= config.catchUpUntilHour) return false;

  const doneToday = db
    .prepare("SELECT 1 FROM job_runs WHERE run_date = ? AND trigger IN ('schedule', 'catch-up') AND error IS NULL AND finished_at IS NOT NULL")
    .get(toYmd(now));
  if (doneToday) return false;

  console.log("[scheduler] today's run was missed (server was off or the computer was asleep) — catching up now");
  runBirthdayJob('catch-up').catch((err) => console.error('[scheduler] catch-up failed:', err));
  return true;
}

export function nextRun() {
  return task ? task.getNextRun() : null;
}

function nextRunText() {
  const next = nextRun();
  return next ? next.toLocaleString('en-IN', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' }) : 'not scheduled';
}

export function stopScheduler() {
  task?.stop();
  task?.destroy?.();
  task = null;
}
