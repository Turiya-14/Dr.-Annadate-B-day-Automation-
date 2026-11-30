// ---------------------------------------------------------------------------
// phone.js — turns any way of writing an Indian mobile number into 91XXXXXXXXXX
//
//   "98765 43210"        → 919876543210
//   "+91-98765-43210"    → 919876543210
//   "09876543210"        → 919876543210
//   "0091 9876543210"    → 919876543210
//   "९८७६५४३२१०"          → 919876543210   (Marathi/Devanagari digits)
//   9876543210 (Excel number cell) → 919876543210
// ---------------------------------------------------------------------------

const DEVANAGARI_DIGITS = /[०-९]/g;

/** Converts Devanagari digits (०-९) to normal digits (0-9). */
export function toAsciiDigits(text) {
  return String(text).replace(DEVANAGARI_DIGITS, (d) => String(d.charCodeAt(0) - 0x0966));
}

function normalizeOne(text) {
  let digits = text.replace(/\D/g, '');
  digits = digits.replace(/^0+/, ''); // drop leading 0 / 00 / 0091…
  if (digits.length === 10) digits = '91' + digits;
  if (digits.length !== 12 || !digits.startsWith('91')) return null;
  if (!/[6-9]/.test(digits[2])) return null; // Indian mobiles start with 6, 7, 8 or 9
  return digits;
}

/**
 * @returns {{ ok: true, mobile: string, warning?: string } | { ok: false, error: string }}
 */
export function normalizeMobile(input) {
  if (input === null || input === undefined) return { ok: false, error: 'Mobile number is empty' };

  if (typeof input === 'number') {
    if (!Number.isFinite(input) || !Number.isInteger(input)) {
      return { ok: false, error: `"${input}" is not a valid mobile number` };
    }
    input = String(input);
  }

  const text = toAsciiDigits(input).trim();
  if (!text) return { ok: false, error: 'Mobile number is empty' };

  // Excel sometimes turns long numbers into 9.87654E+09 — the real digits are lost.
  if (/^\d+(\.\d+)?e\+?\d+$/i.test(text.replace(/\s/g, ''))) {
    return {
      ok: false,
      error: `"${text}" was changed by Excel into scientific notation — format the column as Text and export again`,
    };
  }

  // Some sheets have two numbers in one cell: "9876543210 / 9123456789".
  const parts = text.split(/[\/,;|&]|\bor\b/i).map((p) => p.trim()).filter(Boolean);
  if (parts.length > 1) {
    for (const part of parts) {
      const mobile = normalizeOne(part);
      if (mobile) return { ok: true, mobile, warning: `Had more than one number ("${text}") — used ${mobile}` };
    }
  }

  const mobile = normalizeOne(text);
  if (!mobile) return { ok: false, error: `"${text}" is not a valid Indian mobile number` };
  return { ok: true, mobile };
}

/** 919876543210 → "+91 98765 43210" (for display) */
export function formatMobile(mobile) {
  const m = String(mobile || '');
  if (/^91\d{10}$/.test(m)) return `+91 ${m.slice(2, 7)} ${m.slice(7)}`;
  return m;
}
