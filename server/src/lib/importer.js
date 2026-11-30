// ---------------------------------------------------------------------------
// importer.js — reads a CSV / Excel file of birthdays and checks every row.
//
// Expected columns (headings can be in any order, case does not matter):
//   mobile, name, date, month, year
// Also understood: "Mobile No", "Phone", "Patient Name", "DOB", "मोबाईल", "नाव" …
// The "date" column may also hold a FULL date like 15/08/2015 — then month
// and year columns are optional.
// ---------------------------------------------------------------------------
import path from 'node:path';
import * as XLSX from 'xlsx';
import { db } from '../db.js';
import { toAsciiDigits } from './phone.js';
import { validatePerson, cleanName, parseMonth } from './person.js';

export class ImportError extends Error {}

const MAX_ROWS = 50000;
const MAX_LISTED = 300; // how many error / duplicate rows we send back to the screen

// Ordered by priority: the first alias that matches a column wins.
const ALIASES = {
  mobile: ['mobile', 'mobileno', 'mobilenumber', 'mob', 'mobno', 'whatsapp', 'whatsappno', 'whatsappnumber',
    'phone', 'phoneno', 'phonenumber', 'contact', 'contactno', 'contactnumber', 'cell', 'cellno', 'number',
    'मोबाईल', 'मोबाइल', 'मोबाईलनंबर', 'मोबाईलक्रमांक', 'फोन', 'फोननंबर'],
  name: ['name', 'fullname', 'patientname', 'childname', 'babyname', 'personname', 'nameofpatient', 'नाव', 'पूर्णनाव'],
  date: ['dob', 'dateofbirth', 'birthdate', 'birthday', 'bday', 'dobdate', 'dobday', 'birthdaydate',
    'date', 'day', 'dd', 'जन्मतारीख', 'जन्मदिनांक', 'तारीख', 'दिनांक'],
  month: ['month', 'dobmonth', 'birthmonth', 'mm', 'mon', 'महिना'],
  year: ['year', 'dobyear', 'birthyear', 'yyyy', 'yy', 'वर्ष', 'साल'],
  language: ['language', 'lang', 'भाषा'],
  notes: ['notes', 'note', 'remarks', 'remark', 'comment', 'comments', 'टीप'],
};

function normalizeHeader(value) {
  return String(value ?? '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
}

/** Reads the first sheet of the file into an array of rows (each row = array of cells). */
export function readRows(buffer, filename) {
  const ext = path.extname(filename || '').toLowerCase();
  const warnings = [];
  let workbook;
  try {
    if (ext === '.csv' || ext === '.txt') {
      let text = buffer.toString('utf8');
      if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // remove Excel's "BOM" marker
      if (text.includes('�')) {
        warnings.push('This file is not saved as UTF-8, so Marathi letters may look broken. In Excel use "Save As → CSV UTF-8".');
      }
      // raw: true keeps every value as typed (so 09876543210 keeps its 0, dates stay text)
      workbook = XLSX.read(text, { type: 'string', raw: true });
    } else if (['.xlsx', '.xls', '.xlsm', '.ods'].includes(ext)) {
      workbook = XLSX.read(buffer, { type: 'buffer', cellDates: false });
    } else {
      throw new ImportError('Please upload a .csv, .xlsx or .xls file.');
    }
  } catch (err) {
    if (err instanceof ImportError) throw err;
    throw new ImportError(`Could not read this file (${err.message}). Is it a real CSV/Excel file?`);
  }

  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new ImportError('The file has no sheets.');
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
    header: 1,
    raw: true,
    defval: '',
    blankrows: false,
  });
  return { rows, sheetName, warnings };
}

/** Finds which column holds what. Looks at the first 10 rows for a heading row. */
export function detectColumns(rows) {
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const headers = rows[r].map(normalizeHeader);
    const columns = {};
    for (const [role, aliases] of Object.entries(ALIASES)) {
      for (const alias of aliases) {
        const index = headers.findIndex((h, i) => h === alias && !Object.values(columns).includes(i));
        if (index >= 0) {
          columns[role] = index;
          break;
        }
      }
    }
    if (columns.mobile !== undefined && columns.name !== undefined) {
      const labels = Object.fromEntries(Object.entries(columns).map(([role, i]) => [role, String(rows[r][i]).trim()]));
      return { headerIndex: r, columns, labels, positional: false };
    }
  }

  // No heading row? Assume the standard order: mobile, name, date, month, year.
  const first = rows[0] || [];
  const firstCellDigits = toAsciiDigits(String(first[0] ?? '')).replace(/\D/g, '');
  if (firstCellDigits.length >= 10) {
    return {
      headerIndex: -1,
      columns: { mobile: 0, name: 1, date: 2, month: 3, year: 4 },
      labels: { mobile: '(column 1)', name: '(column 2)', date: '(column 3)', month: '(column 4)', year: '(column 5)' },
      positional: true,
    };
  }

  throw new ImportError(
    'Could not find the column headings. The first row should be: mobile, name, date, month, year',
  );
}

function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === '';
}

const MONTH_WORD = '[A-Za-z\\u0900-\\u097F]+';

/**
 * Works out day / month / year from the date, month and year cells.
 * Handles: separate columns, 15/08/2015, 15-08-15, 2015-08-15, 15 Aug 2015,
 * Aug 15 2015, and real Excel date cells.
 */
export function parseDateCells(dateCell, monthCell, yearCell) {
  const result = { dob_day: dateCell, dob_month: monthCell, dob_year: yearCell };
  const monthGiven = !isBlank(monthCell);

  // Excel stores real dates as numbers (days since 1900).
  if (typeof dateCell === 'number' && !monthGiven && dateCell > 31) {
    const parsed = XLSX.SSF.parse_date_code(dateCell);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return { dob_day: parsed.d, dob_month: parsed.m, dob_year: isBlank(yearCell) ? parsed.y : yearCell };
    }
  }

  if (typeof dateCell !== 'string') return result;
  const text = toAsciiDigits(dateCell).trim();
  if (/^\d{1,2}$/.test(text)) return { ...result, dob_day: text };

  let m;
  const yearOr = (y) => (isBlank(y) ? (isBlank(yearCell) ? null : yearCell) : y);

  // (?!\d) = "not followed by another digit". (\b does not work next to Marathi letters.)
  // 2015-08-15
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(text))) {
    return { dob_day: m[3], dob_month: m[2], dob_year: m[1] };
  }
  // 15/08/2015, 15-08-15, 15.08.2015, 15/08, 15 Aug 2015, 15-Aug-15, 15th August
  if ((m = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?[-/. ]+(\\d{1,2}|${MONTH_WORD})\\.?(?:[-/., ]+(\\d{2,4}))?(?!\\d)`, 'i').exec(text))) {
    let day = m[1];
    let month = m[2];
    // Indian files are DD/MM. If the 2nd number can't be a month (e.g. 08/15/2015), it was MM/DD.
    if (/^\d+$/.test(month) && Number(month) > 12 && Number(day) <= 12) [day, month] = [month, day];
    return { dob_day: day, dob_month: month, dob_year: yearOr(m[3]) };
  }
  // Aug 15 2015, August 15, 2015
  if ((m = new RegExp(`^(${MONTH_WORD})\\.?[ -]+(\\d{1,2})(?:st|nd|rd|th)?(?:,?[ -]+(\\d{2,4}))?(?!\\d)`, 'i').exec(text))) {
    if (!Number.isNaN(parseMonth(m[1]))) return { dob_day: m[2], dob_month: m[1], dob_year: yearOr(m[3]) };
  }
  return result;
}

function cell(row, index) {
  if (index === undefined) return '';
  const value = row[index];
  return value === undefined || value === null ? '' : value;
}

const existsStmt = db.prepare('SELECT id FROM people WHERE mobile = ? AND lower(name) = lower(?)');
const insertStmt = db.prepare(`
  INSERT OR IGNORE INTO people (name, mobile, dob_day, dob_month, dob_year, language, opted_in, notes)
  VALUES (@name, @mobile, @dob_day, @dob_month, @dob_year, @language, @opted_in, @notes)
`);

/**
 * Checks a whole file. With commit=true it also saves the good rows.
 * Returns a summary that the Upload screen shows.
 */
export function importFile(buffer, filename, { commit = false } = {}) {
  const { rows, sheetName, warnings: fileWarnings } = readRows(buffer, filename);
  if (!rows.length) throw new ImportError('The file is empty.');

  const { headerIndex, columns, labels, positional } = detectColumns(rows);
  const dataRows = rows.slice(headerIndex + 1);
  if (dataRows.length > MAX_ROWS) {
    throw new ImportError(`The file has ${dataRows.length} rows. Please split it into files of at most ${MAX_ROWS} rows.`);
  }

  const ready = [];
  const invalid = [];
  const duplicates = [];
  const warnings = [...fileWarnings];
  if (positional) warnings.push('No heading row found — assumed the column order: mobile, name, date, month, year.');
  if (columns.date === undefined) warnings.push('No date / DOB column found.');

  const seen = new Set();
  let totalRows = 0;

  dataRows.forEach((row, i) => {
    const rowNumber = headerIndex + 2 + i; // the row number you see in Excel
    if (row.every(isBlank)) return;
    totalRows++;

    const rawName = cell(row, columns.name);
    const rawMobile = cell(row, columns.mobile);
    const dob = parseDateCells(cell(row, columns.date), cell(row, columns.month), cell(row, columns.year));

    const check = validatePerson({
      name: rawName,
      mobile: rawMobile,
      ...dob,
      language: cell(row, columns.language) || 'mr',
      opted_in: 1,
      notes: cell(row, columns.notes),
    });

    const shown = { row: rowNumber, name: cleanName(rawName), mobile: String(rawMobile).trim() };
    if (!check.ok) {
      invalid.push({ ...shown, reason: check.errors.join('; ') });
      return;
    }
    for (const w of check.warnings) warnings.push(`Row ${rowNumber}: ${w}`);

    const person = check.value;
    const key = `${person.mobile}|${person.name.toLowerCase()}`;
    if (seen.has(key)) {
      duplicates.push({ ...shown, reason: 'Appears twice in this file' });
      return;
    }
    seen.add(key);
    if (existsStmt.get(person.mobile, person.name)) {
      duplicates.push({ ...shown, reason: 'Already saved in the app' });
      return;
    }
    ready.push(person);
  });

  let importedCount = 0;
  if (commit && ready.length) {
    db.transaction(() => {
      for (const person of ready) importedCount += insertStmt.run(person).changes;
    })();
  }

  return {
    fileName: filename,
    sheetName,
    committed: commit,
    columns: labels,
    totalRows,
    readyCount: ready.length,
    importedCount,
    duplicateCount: duplicates.length,
    invalidCount: invalid.length,
    invalid: invalid.slice(0, MAX_LISTED),
    duplicates: duplicates.slice(0, MAX_LISTED),
    warnings: warnings.slice(0, 100),
    preview: ready.slice(0, 10),
  };
}
