// DRY_RUN=true must never contact Turiya, but must still log what it would send.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

let contacted = 0;
const fakeTuriya = http.createServer((req, res) => {
  contacted++;
  res.end('{}');
});
await new Promise((resolve) => fakeTuriya.listen(0, '127.0.0.1', resolve));

Object.assign(process.env, {
  DB_PATH: path.join(os.tmpdir(), `bday-dry-${process.pid}-${Date.now()}.db`),
  JWT_SECRET: 'y'.repeat(48),
  ADMIN_PASSWORD: 'test-password-123',
  DRY_RUN: 'true',
  TURIYA_BASE_URL: `http://127.0.0.1:${fakeTuriya.address().port}`,
  TURIYA_API_KEY: 'k',
  WABA_NUMBER: '919999999999',
  SEND_DELAY_MS: '0',
  ENABLE_SCHEDULER: 'false',
});

const { db } = await import('../src/db.js');
const { runBirthdayJob } = await import('../src/services/birthdays.js');
const { nowInIndia } = await import('../src/lib/dates.js');

after(() => fakeTuriya.close());

test('DRY_RUN logs but never sends, and does not send twice', async () => {
  const t = nowInIndia();
  db.prepare("INSERT INTO people (name, mobile, dob_day, dob_month) VALUES ('Dry Kid', '919000000002', ?, ?)").run(t.day, t.month);

  const run1 = await runBirthdayJob('manual');
  assert.equal(run1.sent, 1);
  assert.equal(run1.dry_run, 1);
  const run2 = await runBirthdayJob('manual');
  assert.equal(run2.sent, 0);
  assert.equal(run2.skipped, 1);

  assert.equal(contacted, 0, 'Turiya must not be contacted in DRY_RUN');
  const msg = db.prepare('SELECT * FROM messages').get();
  assert.equal(msg.status, 'sent');
  assert.equal(msg.dry_run, 1);
  const logged = JSON.parse(msg.api_response);
  assert.equal(logged.dry_run, true);
  assert.equal(logged.body.to, '919000000002');
});

test('missed 08:00 run is caught up once, only between 08:00 and 21:00', async () => {
  const { catchUpIfMissed } = await import('../src/scheduler.js');
  const { getJobStatus } = await import('../src/services/birthdays.js');
  const t = nowInIndia();
  assert.equal(catchUpIfMissed({ ...t, hour: 7, minute: 59 }), false, 'too early');
  assert.equal(catchUpIfMissed({ ...t, hour: 21, minute: 0 }), false, 'too late at night');
  assert.equal(catchUpIfMissed({ ...t, hour: 10, minute: 0 }), true, 'missed → catch up');
  while (getJobStatus().running) await new Promise((r) => setTimeout(r, 10));
  assert.equal(catchUpIfMissed({ ...t, hour: 10, minute: 15 }), false, 'already done today');
});

test('the Settings "send for real" test message reaches Turiya even in DRY_RUN', async () => {
  const { sendBirthdayTemplate } = await import('../src/services/turiya.js');
  const result = await sendBirthdayTemplate({ to: '919000000003', name: 'Test', forceLive: true });
  assert.equal(result.dryRun, false);
  assert.equal(contacted, 1, 'exactly one real request');
});
