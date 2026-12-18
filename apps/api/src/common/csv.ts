export type Cell = string | number | boolean | Date | null | undefined;

const NEEDS_QUOTES = /[",\r\n]/;
/** A leading =, +, -, @, tab or CR makes spreadsheets treat a cell as a formula. */
const FORMULA_LEAD = /^[=+\-@\t\r]/;

function cell(value: Cell): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  // Text is user-entered (names, notes): neutralise formula injection before quoting.
  const text = FORMULA_LEAD.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** RFC 4180 CSV with a UTF-8 byte-order mark so spreadsheet apps read accents correctly. */
export function toCsv(headers: string[], rows: Cell[][]): string {
  const lines = [headers.map(cell).join(','), ...rows.map((row) => row.map(cell).join(','))];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
