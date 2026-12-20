/**
 * Turns rows (the header is just the first row) into CSV text (the format spreadsheets open), following RFC 4180:
 * values are separated by commas, lines end with CRLF, and a value containing a comma,
 * a quote or a line break is wrapped in quotes with its own quotes doubled.
 */
export function toCsv(rows: (string | null)[][]): string {
  return rows.map((row) => row.map(cell).join(',') + '\r\n').join('');
}

/** A phone number may start with "+" or "-" without being a formula. */
const LOOKS_LIKE_PHONE = /^\+?[\d\s().-]+$/;

function cell(value: string | null): string {
  let text = value ?? '';
  // A spreadsheet runs a cell that starts with = + - or @ as a formula. Contact fields
  // are typed by users, so such a value gets a leading apostrophe and is shown as text.
  if (/^[=+\-@\t\r]/.test(text) && !LOOKS_LIKE_PHONE.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
