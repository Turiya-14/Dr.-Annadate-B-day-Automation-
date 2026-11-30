// ---------------------------------------------------------------------------
// person.js — checks and cleans a person's details before saving.
// Used by the Add/Edit form API AND by the CSV/Excel import.
// ---------------------------------------------------------------------------
import { normalizeMobile, toAsciiDigits } from './phone.js';
import { isValidBirthday, nowInIndia, MONTHS } from './dates.js';

export const LANGUAGES = ['mr', 'hi', 'en'];

/** Trim, collapse spaces, remove tabs/new lines (WhatsApp rejects those in names). */
export function cleanName(name) {
  return String(name ?? '').replace(/\s+/g, ' ').trim();
}

function toIntOrNull(value) {
  if (value === null || value === undefined) return null;
  const text = toAsciiDigits(value).trim();
  if (text === '') return null;
  if (!/^\d+$/.test(text)) return NaN;
  return Number(text);
}

/** "15", 15, "Aug", "August", "ऑगस्ट" → 8 */
export function parseMonth(value) {
  const asInt = toIntOrNull(value);
  if (asInt !== null && !Number.isNaN(asInt)) return asInt;
  const text = String(value ?? '').trim().toLowerCase().replace(/\.$/, '');
  if (!text) return null;
  // "aug", "sept", "august" … (at least 3 letters)
  if (text.length >= 3) {
    const english = MONTHS.findIndex((m) => m.toLowerCase().startsWith(text));
    if (english >= 0) return english + 1;
  }
  const marathi = MARATHI_MONTHS.findIndex((names) => names.includes(text));
  if (marathi >= 0) return marathi + 1;
  return NaN;
}

const MARATHI_MONTHS = [
  ['जानेवारी'], ['फेब्रुवारी'], ['मार्च'], ['एप्रिल'], ['मे'], ['जून'],
  ['जुलै'], ['ऑगस्ट', 'ओगस्ट'], ['सप्टेंबर'], ['ऑक्टोबर', 'ओक्टोबर'], ['नोव्हेंबर'], ['डिसेंबर'],
];

/** Accepts 2015, "2015", "15" (→ 2015), "" (→ null). */
export function parseYear(value) {
  const n = toIntOrNull(value);
  if (n === null) return null;
  if (Number.isNaN(n)) return NaN;
  if (n === 0) return null;
  const thisYear = nowInIndia().year;
  if (n < 100) return n <= thisYear % 100 ? 2000 + n : 1900 + n;
  return n;
}

export function parseDay(value) {
  return toIntOrNull(value);
}

/**
 * Validates a person.
 * @param input   raw values (strings or numbers)
 * @param partial true = only check the fields that are present (for PATCH)
 * @returns {{ ok: true, value: object, warnings: string[] } | { ok: false, errors: string[] }}
 */
export function validatePerson(input, { partial = false } = {}) {
  const errors = [];
  const warnings = [];
  const value = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined;

  if (!partial || has('name')) {
    const name = cleanName(input.name);
    if (!name) errors.push('Name is required');
    else if (name.length > 120) errors.push('Name is too long (max 120 characters)');
    else value.name = name;
  }

  if (!partial || has('mobile')) {
    const result = normalizeMobile(input.mobile);
    if (!result.ok) errors.push(result.error);
    else {
      value.mobile = result.mobile;
      if (result.warning) warnings.push(result.warning);
    }
  }

  const touchesDob = !partial || has('dob_day') || has('dob_month') || has('dob_year');
  if (touchesDob) {
    const day = parseDay(input.dob_day);
    const month = parseMonth(input.dob_month);
    const year = parseYear(input.dob_year);
    const thisYear = nowInIndia().year;
    const dobErrors = [];

    if (day === null) dobErrors.push('Birth date (day) is required');
    else if (Number.isNaN(day)) dobErrors.push(`Birth date "${input.dob_day}" is not a number`);
    if (month === null) dobErrors.push('Birth month is required');
    else if (Number.isNaN(month)) dobErrors.push(`Birth month "${input.dob_month}" is not understood`);
    if (Number.isNaN(year)) dobErrors.push(`Birth year "${input.dob_year}" is not a number`);
    else if (year !== null && (year < 1900 || year > thisYear)) dobErrors.push(`Birth year ${year} is not realistic`);
    errors.push(...dobErrors);

    if (!dobErrors.length) {
      if (!isValidBirthday(day, month, year)) {
        errors.push(`${day} ${MONTHS[month - 1] || 'month ' + month}${year ? ' ' + year : ''} is not a real date`);
      } else {
        value.dob_day = day;
        value.dob_month = month;
        value.dob_year = year;
      }
    }
  }

  if (!partial || has('language')) {
    const lang = String(input.language ?? '').trim().toLowerCase() || 'mr';
    if (!LANGUAGES.includes(lang)) errors.push(`Language must be one of: ${LANGUAGES.join(', ')}`);
    else value.language = lang;
  }

  if (!partial || has('opted_in')) {
    const raw = input.opted_in;
    value.opted_in = raw === undefined || raw === null || raw === '' ? 1 : [true, 1, '1', 'true', 'yes'].includes(raw) ? 1 : 0;
  }

  if (!partial || has('notes')) {
    const notes = String(input.notes ?? '').trim();
    if (notes.length > 1000) errors.push('Notes are too long (max 1000 characters)');
    else value.notes = notes || null;
  }

  return errors.length ? { ok: false, errors } : { ok: true, value, warnings };
}
