import { z } from 'zod';
import { AppError } from '../../shared/errors.js';
import type { SortField } from './contacts.types.js';

/**
 * A cursor marks a position in the sorted list: "the row with this sort value and this id".
 * The next page is "the rows after it", which the database finds with an index lookup,
 * however deep into the list we are. OFFSET would have to read and skip every earlier row.
 */
export interface Cursor {
  /** Which way the user is paging from this row. */
  dir: 'next' | 'prev';
  /** The sort the cursor was made for. A name position means nothing in a date-sorted list. */
  sort: SortField;
  /** The row's sort value: its sort_name, or its created_at as text. */
  key: string;
  /** The row's id, which breaks ties between rows with the same sort value. */
  id: string;
}

const cursorSchema = z.object({
  dir: z.enum(['next', 'prev']),
  sort: z.enum(['name', 'createdAt', 'company']),
  key: z.string().max(300),
  id: z.string().regex(/^\d{1,18}$/),
});

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;

/** The client treats the cursor as an opaque string and just sends it back. */
export function encodeCursor(cursor: Cursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

export function decodeCursor(raw: string, expectedSort: SortField): Cursor {
  const invalid = new AppError(400, 'INVALID_CURSOR', 'The page cursor is not valid.');
  let cursor: Cursor;
  try {
    cursor = cursorSchema.parse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')));
  } catch {
    throw invalid;
  }
  if (cursor.sort !== expectedSort) throw invalid;
  if (cursor.sort === 'createdAt' && !ISO_TIMESTAMP.test(cursor.key)) throw invalid;
  return cursor;
}
