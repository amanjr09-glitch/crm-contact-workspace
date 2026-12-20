import type { Contact } from '../api/types';

/** A phone number may start with "+" or "-" without being a formula. */
const LOOKS_LIKE_PHONE = /^\+?[\d\s().-]+$/;

/** One value of a CSV line. The same rules as the server's export (server/src/shared/csv.ts). */
function cell(value: string | null): string {
  let text = value ?? '';
  // A spreadsheet runs a cell that starts with = + - or @ as a formula. Contact fields
  // are typed by users, so such a value gets a leading apostrophe and is shown as text.
  if (/^[=+\-@\t\r]/.test(text) && !LOOKS_LIKE_PHONE.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** The contacts already on screen as CSV text: used to export the rows ticked on a page. */
export function contactsToCsv(contacts: Contact[]): string {
  const rows = contacts.map((contact) => [
    contact.firstName,
    contact.lastName,
    contact.email,
    contact.phone,
    contact.company,
    contact.tags.map((tag) => tag.name).join('; '),
    contact.createdAt.slice(0, 10),
  ]);
  const header = ['First name', 'Last name', 'Email', 'Phone', 'Company', 'Tags', 'Created'];
  return [header, ...rows].map((row) => row.map(cell).join(',') + '\r\n').join('');
}

/** Makes the browser save `text` as a file, by clicking a temporary link to it. */
export function downloadCsv(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
