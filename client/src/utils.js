// utils.js — formatting helpers (dates are always shown in India time)

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));
const TZ = 'Asia/Kolkata';

/** 919876543210 → +91 98765 43210 */
export function formatMobile(mobile) {
  const m = String(mobile || '');
  return /^91\d{10}$/.test(m) ? `+91 ${m.slice(2, 7)} ${m.slice(7)}` : m;
}

/** "15 Aug 2018" or "15 Aug" */
export function birthdayText(person) {
  const base = `${person.dob_day} ${MONTHS_SHORT[person.dob_month - 1]}`;
  return person.dob_year ? `${base} ${person.dob_year}` : base;
}

const dateTimeFmt = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const fullDateTimeFmt = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** ISO timestamp → "30 Nov, 8:00 am" (India time) */
export function formatDateTime(iso, { full = false } = {}) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return (full ? fullDateTimeFmt : dateTimeFmt).format(d);
}

const ymdFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });

function ymdToUtc(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** "2026-12-01" → "Tomorrow" / "Wed, 2 Dec" (compared to todayYmd) */
export function dayLabel(ymd, todayYmd) {
  const diff = Math.round((ymdToUtc(ymd) - ymdToUtc(todayYmd)) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return ymdFmt.format(new Date(ymdToUtc(ymd)));
}

/** "2026-12-01" → "Tuesday 1 December" (shown small above the big title) */
export function eyebrowDate(ymd) {
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(ymdToUtc(ymd)));
}

export function longDate(ymd) {
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(ymdToUtc(ymd)));
}

export function ageText(age) {
  if (age === null || age === undefined) return '';
  if (age === 0) return 'Born this year';
  return `Turns ${age}`;
}

export function plural(n, one, many = `${one}s`) {
  return `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
}

/** Pretty-prints the stored API response (JSON text) for the message log. */
export function prettyJson(text) {
  if (!text) return '';
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return String(text);
  }
}
