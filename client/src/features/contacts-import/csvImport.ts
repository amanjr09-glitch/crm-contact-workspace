import type { ImportContact } from '../../api/types';
import { EMPTY_VALUES, toNewContact, validate, type FieldName } from '../contact-detail/formLogic';

/**
 * Reading a contacts CSV file in the browser, before anything is sent to the server:
 * split the text into rows, work out which column is which, and check every row.
 * No React here, so all of it is unit-tested.
 */

/**
 * Splits CSV text into rows of values (RFC 4180). A value in quotes may contain commas,
 * line breaks, and quotes written twice (""). Empty lines are dropped.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let inQuotes = false;
  // Some programs start a file with an invisible "byte order mark". Skip it.
  const input = text.replace(/^\uFEFF/, '');

  const endValue = () => {
    row.push(value);
    value = '';
  };
  const endRow = () => {
    endValue();
    if (row.some((cell) => cell.trim() !== '')) rows.push(row);
    row = [];
  };

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (inQuotes) {
      if (char === '"' && input[i + 1] === '"') {
        value += '"';
        i++; // The second quote of a doubled pair.
      } else if (char === '"') {
        inQuotes = false;
      } else {
        value += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      endValue();
    } else if (char === '\n') {
      endRow();
    } else if (char !== '\r') {
      value += char;
    }
  }
  // The last line may not end with a line break.
  if (value !== '' || row.length > 0) endRow();
  return rows;
}

/** The column names we recognise, written without spaces, capitals or punctuation. */
const COLUMN_NAMES: Record<string, FieldName | 'tags' | 'name'> = {
  firstname: 'firstName',
  first: 'firstName',
  givenname: 'firstName',
  lastname: 'lastName',
  last: 'lastName',
  surname: 'lastName',
  familyname: 'lastName',
  name: 'name',
  fullname: 'name',
  email: 'email',
  emailaddress: 'email',
  phone: 'phone',
  phonenumber: 'phone',
  mobile: 'phone',
  telephone: 'phone',
  company: 'company',
  organisation: 'company',
  organization: 'company',
  tags: 'tags',
  tag: 'tags',
  labels: 'tags',
};

export interface ParsedImport {
  /** Rows that passed every check, with the line of the file they came from. */
  ready: { line: number; contact: ImportContact }[];
  /** Rows that will be skipped, and why. */
  problems: { line: number; message: string }[];
  /** Set when the file as a whole cannot be used. */
  fileProblem?: string;
}

/** The export writes 'apostrophe + value' for values a spreadsheet would run as a formula. */
const undoFormulaGuard = (value: string) => (/^'[=+\-@]/.test(value) ? value.slice(1) : value);

export function csvToContacts(text: string): ParsedImport {
  const [header, ...lines] = parseCsv(text);
  const result: ParsedImport = { ready: [], problems: [] };
  if (!header) return { ...result, fileProblem: 'The file is empty.' };

  // Which position holds which field: { firstName: 2, email: 0, ... }
  const columns: Partial<Record<FieldName | 'tags' | 'name', number>> = {};
  header.forEach((title, index) => {
    const field = COLUMN_NAMES[title.toLowerCase().replace(/[^a-z]/g, '')];
    if (field) columns[field] ??= index;
  });

  const hasNames = columns.firstName !== undefined && columns.lastName !== undefined;
  if (!hasNames && columns.name === undefined) {
    return {
      ...result,
      fileProblem:
        'The first line must name the columns, and they must include First name and Last name (or Name).',
    };
  }
  if (lines.length === 0)
    return { ...result, fileProblem: 'The file has no contacts under its header line.' };

  lines.forEach((cells, index) => {
    const line = index + 2; // Line 1 is the header.
    const cell = (field: FieldName | 'tags' | 'name') =>
      undoFormulaGuard((cells[columns[field] ?? -1] ?? '').trim());

    const values = { ...EMPTY_VALUES };
    for (const field of Object.keys(EMPTY_VALUES) as FieldName[]) values[field] = cell(field);
    if (!hasNames) {
      // A single "Name" column: the first word is the first name, the rest the last name.
      const [first = '', ...rest] = cell('name').split(/\s+/);
      values.firstName = first;
      values.lastName = rest.join(' ');
    }

    // The same checks as the Add contact form.
    const firstError = Object.values(validate(values))[0];
    if (firstError) return result.problems.push({ line, message: firstError });

    const tags = [
      ...new Set(
        cell('tags')
          .split(';')
          .map((tag) => tag.trim())
          .filter(Boolean),
      ),
    ];
    if (tags.some((tag) => tag.length > 30)) {
      return result.problems.push({ line, message: 'A tag can be at most 30 characters' });
    }
    result.ready.push({
      line,
      contact: { ...toNewContact(values), ...(tags.length > 0 && { tags: tags.slice(0, 10) }) },
    });
  });

  return result;
}
