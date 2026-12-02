// End-to-end test of the API against a FAKE Turiya server (nothing real is sent).
// It checks that the request we send to Turiya has exactly the right URL,
// headers and JSON body. Run with:  npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const FAIL_NUMBER = '917000000099'; // the fake Turiya rejects this one (HTTP 400)
const FAIL_200_NUMBER = '917000000098'; // rejected Turiya-style: "200 OK" with an error inside
const received = []; // every message request the fake Turiya got
let templateListHeaders = null;
let rejectKey = false;

const fakeTuriya = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const json = JSON.parse(body || '{}');
    res.setHeader('content-type', 'application/json');
    if (req.url === '/REST/directApi/getTemplateList') {
      templateListHeaders = req.headers;
      if (rejectKey) {
        // Real Turiya behaviour: HTTP 200 with the error inside the body
        return res.end(JSON.stringify([{ errorDescription: 'InvalidKey', errorCode: 1051 }]));
      }
      return res.end(JSON.stringify({
        status: 'success',
        data: [
          { templateName: 'mar_birthday', language: 'mr', status: 'APPROVED' },
          { templateName: 'diwali_offer', language: 'en', status: 'APPROVED' },
        ],
      }));
    }
    received.push({ method: req.method, url: req.url, headers: req.headers, body: json });
    if (json.to === FAIL_200_NUMBER) {
      res.end(JSON.stringify([{ errorDescription: 'InvalidRecipient', errorCode: 1100 }]));
    } else if (json.to === FAIL_NUMBER) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: { message: 'Invalid recipient' } }));
    } else {
      res.end(JSON.stringify({ messages: [{ id: `wamid.${received.length}` }] }));
    }
  });
});
await new Promise((resolve) => fakeTuriya.listen(0, '127.0.0.1', resolve));

Object.assign(process.env, {
  DB_PATH: path.join(os.tmpdir(), `bday-api-${process.pid}-${Date.now()}.db`),
  JWT_SECRET: 'x'.repeat(48),
  ADMIN_USERNAME: 'admin',
  ADMIN_PASSWORD: 'test-password-123',
  DRY_RUN: 'false',
  TURIYA_BASE_URL: `http://127.0.0.1:${fakeTuriya.address().port}/`,
  TURIYA_API_KEY: 'test-key-abc',
  WABA_NUMBER: '919999999999',
  TEMPLATE_NAME: 'mar_birthday',
  TEMPLATE_LANG: 'mr',
  SEND_DELAY_MS: '0',
  ENABLE_SCHEDULER: 'false',
});

const { createApp } = await import('../src/app.js');
const { ensureAdmin } = await import('../src/auth.js');
const { nowInIndia, addDays } = await import('../src/lib/dates.js');

let server;
let base;
let token;

before(async () => {
  ensureAdmin();
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(() => {
  server.close();
  fakeTuriya.close();
});

async function call(method, url, body, { auth = true, form } = {}) {
  const headers = {};
  if (auth && token) headers.authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(base + url, { method, headers, body: payload });
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
  return { status: res.status, data };
}

async function waitForRun() {
  for (let i = 0; i < 100; i++) {
    const { data } = await call('GET', '/run-status');
    if (!data.running) return data;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('run did not finish');
}

const today = nowInIndia();
const tomorrow = addDays(today, 1);

test('API needs a login', async () => {
  assert.equal((await call('GET', '/people', undefined, { auth: false })).status, 401);
  assert.equal((await call('GET', '/health', undefined, { auth: false })).status, 200);
});

test('login: wrong password refused, right password gives a token', async () => {
  const wrong = await call('POST', '/auth/login', { username: 'admin', password: 'nope' }, { auth: false });
  assert.equal(wrong.status, 401);
  const right = await call('POST', '/auth/login', { username: 'admin', password: 'test-password-123' }, { auth: false });
  assert.equal(right.status, 200);
  token = right.data.token;
  assert.ok(token);
});

test('add, duplicate, invalid, search, edit, opt-out, delete', async () => {
  const created = await call('POST', '/people', {
    name: 'आरव पाटील', mobile: '+91 98765-43210', dob_day: today.day, dob_month: today.month, dob_year: today.year - 8, // -8 keeps 29 Feb valid
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.mobile, '919876543210');
  assert.equal(created.data.language, 'mr');
  assert.equal(created.data.opted_in, 1);

  const dup = await call('POST', '/people', { name: 'आरव पाटील', mobile: '9876543210', dob_day: 1, dob_month: 1 });
  assert.equal(dup.status, 409);

  // Same phone, different name (sibling) is allowed
  const sibling = await call('POST', '/people', { name: 'Siya Patil', mobile: '9876543210', dob_day: tomorrow.day, dob_month: tomorrow.month });
  assert.equal(sibling.status, 201);

  const invalid = await call('POST', '/people', { name: 'X', mobile: '9876500000', dob_day: 31, dob_month: 2 });
  assert.equal(invalid.status, 400);

  const search = await call('GET', '/people?q=आरव');
  assert.equal(search.data.total, 1);
  const byNumber = await call('GET', '/people?q=98765');
  assert.equal(byNumber.data.total, 2);

  const edited = await call('PUT', `/people/${sibling.data.id}`, {
    name: 'Siya Patil', mobile: '9876543210', dob_day: tomorrow.day, dob_month: tomorrow.month, dob_year: '', notes: 'twin',
  });
  assert.equal(edited.data.notes, 'twin');

  const extra = await call('POST', '/people', { name: 'Temp', mobile: '9000000005', dob_day: 3, dob_month: 3 });
  const off = await call('PATCH', `/people/${extra.data.id}`, { opted_in: 0 });
  assert.equal(off.data.opted_in, 0);
  assert.equal((await call('DELETE', `/people/${extra.data.id}`)).status, 200);
  assert.equal((await call('GET', `/people/${extra.data.id}`)).status, 404);
});

test('CSV import: check first, then save, then duplicates are skipped', async () => {
  const csv = [
    'Mobile No,Name,Date,Month,Year',
    `9123456780,Rahul Deshmukh,${today.day},${today.month},1990`,
    `+91 91234 56781,सई जोशी,${today.day},${today.month},`,
    `${FAIL_NUMBER.slice(2)},Failing Number,${today.day},${today.month},2000`,
    '9123456780,Rahul Deshmukh,1,1,1990', // duplicate inside the file
    '12345,Bad Number,1,1,2000',
    '9123456782,Bad Date,31,4,2000',
    '9876543210,आरव पाटील,1,1,2019', // already saved
    ',,,,', // blank row is ignored
  ].join('\n');

  const send = (commit) => {
    const form = new FormData();
    form.append('file', new Blob(['﻿' + csv], { type: 'text/csv' }), 'birthdays.csv');
    return call('POST', `/import?commit=${commit}`, undefined, { form });
  };

  const check = await send(false);
  assert.equal(check.status, 200, JSON.stringify(check.data));
  assert.equal(check.data.totalRows, 7);
  assert.equal(check.data.readyCount, 3);
  assert.equal(check.data.importedCount, 0);
  assert.equal(check.data.duplicateCount, 2);
  assert.equal(check.data.invalidCount, 2);
  assert.equal(check.data.columns.mobile, 'Mobile No');
  assert.deepEqual(check.data.invalid.map((r) => r.row), [6, 7]);

  const save = await send(true);
  assert.equal(save.data.importedCount, 3);

  const again = await send(true);
  assert.equal(again.data.importedCount, 0);
  assert.equal(again.data.duplicateCount, 5);
});

test('import rejects unknown file types', async () => {
  const form = new FormData();
  form.append('file', new Blob(['hello']), 'notes.pdf');
  const res = await call('POST', '/import?commit=false', undefined, { form });
  assert.equal(res.status, 400);
});

test('Excel (.xlsx) import with a full DOB column', async () => {
  const XLSX = await import('xlsx');
  // Use dates 10 and 11 days from now so they never collide with "today" in other tests.
  const d1 = addDays(today, 10);
  const d2 = addDays({ ...today, year: 2020 }, 11);
  const excelSerial = (Date.UTC(d2.year, d2.month - 1, d2.day) - Date.UTC(1899, 11, 30)) / 86400000;
  const pad = (n) => String(n).padStart(2, '0');
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Patient Name', 'Mobile', 'DOB'],
    ['Excel Kid', 9123456790, `${pad(d1.day)}/${pad(d1.month)}/2020`],
    ['Excel Date Cell', 9123456791, { t: 'n', v: excelSerial, z: 'dd-mm-yyyy' }], // a real Excel date cell
  ]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Sheet1');
  const buffer = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });

  const form = new FormData();
  form.append('file', new Blob([buffer]), 'patients.xlsx');
  const res = await call('POST', '/import?commit=true', undefined, { form });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(res.data.importedCount, 2, JSON.stringify(res.data));
  const kid = (await call('GET', '/people?q=Excel Date')).data.items[0];
  assert.deepEqual([kid.dob_day, kid.dob_month, kid.dob_year], [d2.day, d2.month, d2.year]);
});

test('dashboard lists today and the next 7 days', async () => {
  const { data } = await call('GET', '/dashboard');
  assert.equal(data.today.length, 4); // आरव, Rahul, सई, Failing Number
  assert.equal(data.counts.pending, 4);
  assert.equal(data.upcoming.length, 7);
  assert.ok(data.upcoming[0].people.some((p) => p.name === 'Siya Patil'));
});

test('Send now → exact Turiya request; failures logged; no double sending', async () => {
  // opt one person out: they must NOT get a message
  const sai = (await call('GET', '/people?q=सई')).data.items[0];
  await call('PATCH', `/people/${sai.id}`, { opted_in: 0 });

  const start = await call('POST', '/run-today-now');
  assert.equal(start.status, 202);
  const status = await waitForRun();
  assert.equal(status.last.total, 3);
  assert.equal(status.last.sent, 2);
  assert.equal(status.last.failed, 1);

  assert.equal(received.length, 3);
  const first = received.find((r) => r.body.to === '919876543210');
  assert.equal(first.method, 'POST');
  assert.equal(first.url, '/REST/directApi/message');
  assert.equal(first.headers.key, 'test-key-abc');
  assert.equal(first.headers.wabanumber, '919999999999');
  assert.equal(first.headers['content-type'], 'application/json');
  assert.deepEqual(first.body, {
    messaging_product: 'whatsapp',
    to: '919876543210',
    type: 'template',
    template: {
      name: 'mar_birthday',
      language: { policy: 'deterministic', code: 'mr' },
      components: [{ type: 'body', parameters: [{ type: 'text', text: 'आरव पाटील' }] }],
    },
  });
  assert.ok(!received.some((r) => r.body.to === sai.mobile), 'opted-out person must not be messaged');

  // Second run: the 2 already sent are skipped, the failed one is retried
  await call('POST', '/run-today-now');
  const again = await waitForRun();
  assert.equal(again.last.sent, 0);
  assert.equal(again.last.skipped, 2);
  assert.equal(again.last.failed, 1);
  assert.equal(received.length, 4);

  const log = await call('GET', '/messages?status=failed');
  assert.equal(log.data.total, 2);
  assert.match(log.data.items[0].api_response, /Invalid recipient/);

  const dash = await call('GET', '/dashboard');
  assert.equal(dash.data.counts.sent, 2);
  assert.equal(dash.data.counts.failed, 1);
  assert.equal(dash.data.counts.optedOut, 1);
});

test('send-test sends to one number and logs it as a test', async () => {
  const res = await call('POST', '/send-test', { mobile: '9000000001', name: 'Test Name' });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(res.data.message.kind, 'test');
  assert.equal(received.at(-1).body.to, '919000000001');
  assert.equal(received.at(-1).body.template.components[0].parameters[0].text, 'Test Name');

  const bad = await call('POST', '/send-test', { mobile: '123' });
  assert.equal(bad.status, 400);

  // Turiya-style error ("200 OK" with errorCode inside) must be logged as FAILED, not sent
  const rejected = await call('POST', '/send-test', { mobile: FAIL_200_NUMBER.slice(2), name: 'X' });
  assert.equal(rejected.data.ok, false);
  assert.equal(rejected.data.message.status, 'failed');
  assert.match(rejected.data.message.api_response, /InvalidRecipient/);
});

test('connection check reads the template list (sends no message)', async () => {
  const before = received.length;
  const ok = await call('POST', '/turiya-check');
  assert.equal(ok.status, 200);
  assert.equal(ok.data.ok, true);
  assert.equal(ok.data.keyWorks, true);
  assert.equal(ok.data.templateFound, true);
  assert.deepEqual(ok.data.templateMatches, [{ name: 'mar_birthday', language: 'mr', status: 'APPROVED' }]);
  assert.equal(templateListHeaders.key, 'test-key-abc');
  assert.equal(templateListHeaders.wabanumber, '919999999999');
  assert.equal(received.length, before, 'no WhatsApp message may be sent by the check');

  rejectKey = true;
  const bad = await call('POST', '/turiya-check');
  rejectKey = false;
  assert.equal(bad.data.ok, false);
  assert.match(bad.data.error, /refused the key.*InvalidKey/);

  // A key with * or • (copied from a hidden display) is caught before calling Turiya.
  const { config } = await import('../src/config.js');
  const realKey = config.turiya.apiKey;
  config.turiya.apiKey = '0123abcd45••'; // made-up example
  const masked = await call('POST', '/turiya-check');
  config.turiya.apiKey = realKey;
  assert.equal(masked.data.ok, false);
  assert.match(masked.data.error, /hidden key/);
});

test('stats and settings never expose the API key', async () => {
  const stats = await call('GET', '/stats');
  assert.equal(stats.data.today.sent, 2);
  assert.equal(stats.data.allTime.sent, 2);
  const settings = await call('GET', '/settings');
  assert.equal(settings.data.turiya.apiKeySet, true);
  assert.ok(!JSON.stringify(settings.data).includes('test-key-abc'));
});

test('changing the password logs out old sessions', async () => {
  const bad = await call('POST', '/auth/change-password', { currentPassword: 'wrong', newPassword: 'another-pass-1' });
  assert.equal(bad.status, 400);
  const old = token;
  const res = await call('POST', '/auth/change-password', { currentPassword: 'test-password-123', newPassword: 'another-pass-1' });
  assert.equal(res.status, 200);
  token = old;
  assert.equal((await call('GET', '/stats')).status, 401);
  token = res.data.token;
  assert.equal((await call('GET', '/stats')).status, 200);
});

test('delete all people needs typed confirmation', async () => {
  assert.equal((await call('DELETE', '/people', { confirm: 'yes' })).status, 400);
  const res = await call('DELETE', '/people', { confirm: 'DELETE' });
  assert.ok(res.data.deleted > 0);
  // message log is kept
  assert.ok((await call('GET', '/messages')).data.total > 0);
});
