// Unit tests for the small helpers. Run with:  npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

// importer.js opens the database, so point it at a throwaway file first.
process.env.DB_PATH = path.join(os.tmpdir(), `bday-helpers-${process.pid}-${Date.now()}.db`);

const { normalizeMobile, formatMobile } = await import('../src/lib/phone.js');
const { birthdayKeysFor, isValidBirthday, isLeapYear, addDays, nowInIndia } = await import('../src/lib/dates.js');
const { validatePerson, parseMonth, parseYear } = await import('../src/lib/person.js');
const { parseDateCells } = await import('../src/lib/importer.js');

test('mobile numbers are normalised to 91XXXXXXXXXX', () => {
  const cases = {
    '9876543210': '919876543210',
    '98765 43210': '919876543210',
    '+91 98765-43210': '919876543210',
    '+91-9876543210': '919876543210',
    '09876543210': '919876543210',
    '0091 9876543210': '919876543210',
    '919876543210': '919876543210',
    '091 98765 43210': '919876543210',
    '९८७६५४३२१०': '919876543210',
    '6000000001': '916000000001',
  };
  for (const [input, expected] of Object.entries(cases)) {
    const result = normalizeMobile(input);
    assert.equal(result.ok, true, `${input} should be valid`);
    assert.equal(result.mobile, expected, input);
  }
  assert.equal(normalizeMobile(9876543210).mobile, '919876543210'); // Excel number cell
});

test('bad mobile numbers are rejected with a reason', () => {
  for (const bad of ['', '12345', '5876543210', '98765432101234', 'abc', null, '020 2567 8901']) {
    const result = normalizeMobile(bad);
    assert.equal(result.ok, false, `${bad} should be invalid`);
    assert.ok(result.error);
  }
  assert.match(normalizeMobile('9.87654E+09').error, /scientific/);
});

test('two numbers in one cell → first valid one + a warning', () => {
  const result = normalizeMobile('9876543210 / 9123456789');
  assert.equal(result.mobile, '919876543210');
  assert.ok(result.warning);
});

test('formatMobile', () => {
  assert.equal(formatMobile('919876543210'), '+91 98765 43210');
});

test('29 Feb birthdays are wished on 28 Feb in non-leap years only', () => {
  assert.equal(isLeapYear(2024), true);
  assert.equal(isLeapYear(2026), false);
  assert.equal(isLeapYear(2000), true);
  assert.equal(isLeapYear(2100), false);

  assert.deepEqual(birthdayKeysFor({ year: 2027, month: 2, day: 28 }), [{ day: 28, month: 2 }, { day: 29, month: 2 }]);
  assert.deepEqual(birthdayKeysFor({ year: 2028, month: 2, day: 28 }), [{ day: 28, month: 2 }]);
  assert.deepEqual(birthdayKeysFor({ year: 2028, month: 2, day: 29 }), [{ day: 29, month: 2 }]);
  assert.deepEqual(birthdayKeysFor({ year: 2027, month: 3, day: 1 }), [{ day: 1, month: 3 }]);
});

test('birthday validation', () => {
  assert.equal(isValidBirthday(29, 2, null), true); // year unknown → allow 29 Feb
  assert.equal(isValidBirthday(29, 2, 2024), true);
  assert.equal(isValidBirthday(29, 2, 2023), false);
  assert.equal(isValidBirthday(31, 4, null), false);
  assert.equal(isValidBirthday(0, 1, null), false);
});

test('addDays crosses month and year ends', () => {
  assert.deepEqual(addDays({ year: 2026, month: 12, day: 31 }, 1), { year: 2027, month: 1, day: 1 });
  assert.deepEqual(addDays({ year: 2027, month: 2, day: 28 }, 1), { year: 2027, month: 3, day: 1 });
});

test('nowInIndia is India time (UTC+5:30)', () => {
  // 2026-11-30 20:00 UTC = 2026-12-01 01:30 in India
  assert.deepEqual(nowInIndia(new Date('2026-11-30T20:00:00Z')), { year: 2026, month: 12, day: 1, hour: 1, minute: 30 });
});

test('month and year parsing', () => {
  assert.equal(parseMonth('Aug'), 8);
  assert.equal(parseMonth('august'), 8);
  assert.equal(parseMonth('Sept'), 9);
  assert.equal(parseMonth('ऑगस्ट'), 8);
  assert.equal(parseMonth('08'), 8);
  assert.ok(Number.isNaN(parseMonth('xyz')));
  assert.equal(parseYear('15'), 2015);
  assert.equal(parseYear('85'), 1985);
  assert.equal(parseYear(''), null);
  assert.equal(parseYear('२०१५'), 2015);
});

test('validatePerson cleans and checks everything', () => {
  const ok = validatePerson({ name: '  आरव   पाटील ', mobile: '98765 43210', dob_day: '5', dob_month: 'Jan', dob_year: '2019' });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.value, {
    name: 'आरव पाटील', mobile: '919876543210', dob_day: 5, dob_month: 1, dob_year: 2019, language: 'mr', opted_in: 1, notes: null,
  });

  const bad = validatePerson({ name: '', mobile: '123', dob_day: '31', dob_month: '2', dob_year: '' });
  assert.equal(bad.ok, false);
  assert.equal(bad.errors.length, 3);
});

test('date cells in many formats', () => {
  const p = (d, m = '', y = '') => {
    const r = parseDateCells(d, m, y);
    return [Number(r.dob_day), parseMonth(r.dob_month), r.dob_year === null || r.dob_year === '' ? null : parseYear(r.dob_year)];
  };
  assert.deepEqual(p('15', '8', '2015'), [15, 8, 2015]);
  assert.deepEqual(p(15, 8, 2015), [15, 8, 2015]);
  assert.deepEqual(p('15/08/2015'), [15, 8, 2015]);
  assert.deepEqual(p('15-08-15'), [15, 8, 2015]);
  assert.deepEqual(p('15.08.2015'), [15, 8, 2015]);
  assert.deepEqual(p('2015-08-15'), [15, 8, 2015]);
  assert.deepEqual(p('15 Aug 2015'), [15, 8, 2015]);
  assert.deepEqual(p('15-Aug'), [15, 8, null]);
  assert.deepEqual(p('15th August 2015'), [15, 8, 2015]);
  assert.deepEqual(p('Aug 15, 2015'), [15, 8, 2015]);
  assert.deepEqual(p('15 ऑगस्ट'), [15, 8, null]);
  assert.deepEqual(p('08/15/2015'), [15, 8, 2015]); // US order detected
  assert.deepEqual(p('15/08/2015 00:00:00'), [15, 8, 2015]);
  assert.deepEqual(p(42231), [15, 8, 2015]); // Excel date serial for 15-Aug-2015
  assert.deepEqual(p('15/08', '', '2016'), [15, 8, 2016]); // year from its own column
});
