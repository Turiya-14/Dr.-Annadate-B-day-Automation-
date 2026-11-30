// ---------------------------------------------------------------------------
// dates.js — all date logic, always in India time (Asia/Kolkata), no matter
// which timezone the VPS itself is set to.
// ---------------------------------------------------------------------------
export const TZ = 'Asia/Kolkata';

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const istFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Current date and time in India → { year, month, day, hour, minute } */
export function nowInIndia(date = new Date()) {
  const parts = Object.fromEntries(istFormatter.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Days in a month. Without a year, February is allowed to have 29 days. */
export function daysInMonth(month, year) {
  if (month === 2) return year == null ? 29 : isLeapYear(year) ? 29 : 28;
  return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

/** { year, month, day } → "YYYY-MM-DD" */
export function toYmd({ year, month, day }) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** "YYYY-MM-DD" → { year, month, day } (or null if invalid) */
export function fromYmd(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || ''));
  if (!m) return null;
  const d = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  if (d.month < 1 || d.month > 12 || d.day < 1 || d.day > daysInMonth(d.month, d.year)) return null;
  return d;
}

export function addDays({ year, month, day }, n) {
  const d = new Date(Date.UTC(year, month - 1, day + n));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/**
 * Which birthdays (day + month) are celebrated on a given calendar date?
 * Normally just that day. But on 28 Feb of a NON-leap year we also include
 * people born on 29 Feb — otherwise they would get no wish at all that year.
 */
export function birthdayKeysFor({ year, month, day }) {
  const keys = [{ day, month }];
  if (month === 2 && day === 28 && !isLeapYear(year)) keys.push({ day: 29, month: 2 });
  return keys;
}

/** Is this a real birthday? (year optional) */
export function isValidBirthday(day, month, year) {
  if (!Number.isInteger(day) || !Number.isInteger(month)) return false;
  if (month < 1 || month > 12) return false;
  if (year != null && !Number.isInteger(year)) return false;
  return day >= 1 && day <= daysInMonth(month, year ?? null);
}

/** Age the person turns on `onDate` (null when birth year is unknown). */
export function ageOn(dobYear, onDate) {
  if (!dobYear) return null;
  const age = onDate.year - dobYear;
  return age >= 0 ? age : null;
}
