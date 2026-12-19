import type { Db } from '../../db/pool.js';
import type { ContactChanges, ContactFilters, ContactRecord, SortField } from './contacts.types.js';

/** All SQL for the contacts table lives in this file. */

const COLUMNS = `
  c.id,
  c.first_name AS "firstName",
  c.last_name  AS "lastName",
  c.email,
  c.phone,
  c.company,
  c.version,
  c.created_at AS "createdAt",
  c.updated_at AS "updatedAt"`;

/**
 * How each sort works:
 *   column - what ORDER BY uses. Each one has a matching (column, id) index.
 *   key    - the same value as text, which goes into the page cursor.
 *   cast   - how to turn the cursor text back into the column's type.
 * created_at is written with microseconds so a cursor never lands "between" two rows.
 */
const SORTS: Record<SortField, { column: string; key: string; cast: string }> = {
  name: { column: 'c.sort_name', key: 'c.sort_name', cast: 'text' },
  createdAt: {
    column: 'c.created_at',
    key: `to_char(c.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
    cast: 'timestamptz',
  },
};

export async function findById(
  db: Db,
  id: string,
  options: { lock?: boolean } = {},
): Promise<ContactRecord | null> {
  // FOR UPDATE makes any other transaction that wants this row wait until we commit.
  const result = await db.query<ContactRecord>(
    `SELECT ${COLUMNS} FROM contacts c WHERE c.id = $1 ${options.lock ? 'FOR UPDATE' : ''}`,
    [id],
  );
  return result.rows[0] ?? null;
}

/** Of the given ids, the ones that really exist. */
export async function findExistingIds(db: Db, ids: string[]): Promise<string[]> {
  const result = await db.query<{ id: string }>(
    'SELECT id FROM contacts WHERE id = ANY($1::bigint[])',
    [ids],
  );
  return result.rows.map((row) => row.id);
}

export interface PageRequest {
  sort: SortField;
  /** Direction to read the index in. */
  ascending: boolean;
  /** Start strictly after this row (in the reading direction). Omit for the first page. */
  after?: { key: string; id: string };
  limit: number;
}

export async function findPage(
  db: Db,
  filters: ContactFilters,
  page: PageRequest,
): Promise<Array<ContactRecord & { sortKey: string }>> {
  const { clauses, params } = buildWhere(filters);
  const sort = SORTS[page.sort];
  const direction = page.ascending ? 'ASC' : 'DESC';

  if (page.after) {
    // Row comparison: (a, b) > (x, y) means a > x, or a = x and b > y.
    // It matches the (column, id) index exactly, so this is a seek, not a scan.
    params.push(page.after.key, page.after.id);
    const operator = page.ascending ? '>' : '<';
    clauses.push(
      `(${sort.column}, c.id) ${operator} ($${params.length - 1}::${sort.cast}, $${params.length}::bigint)`,
    );
  }

  params.push(page.limit);
  const result = await db.query<ContactRecord & { sortKey: string }>(
    `SELECT ${COLUMNS}, ${sort.key} AS "sortKey"
     FROM contacts c
     ${toWhereSql(clauses)}
     ORDER BY ${sort.column} ${direction}, c.id ${direction}
     LIMIT $${params.length}`,
    params,
  );
  return result.rows;
}

/** Counts matching contacts but stops at `cap`, so a broad filter never counts millions of rows. */
export async function countMatches(db: Db, filters: ContactFilters, cap: number): Promise<number> {
  const { clauses, params } = buildWhere(filters);
  params.push(cap);
  const result = await db.query<{ count: number }>(
    `SELECT count(*)::int AS count
     FROM (SELECT 1 FROM contacts c ${toWhereSql(clauses)} LIMIT $${params.length}) AS capped`,
    params,
  );
  return result.rows[0]!.count;
}

const COLUMN_OF = {
  firstName: 'first_name',
  lastName: 'last_name',
  email: 'email',
  phone: 'phone',
  company: 'company',
} as const satisfies Record<keyof ContactChanges, string>;

/**
 * Saves the changes only if the row is still at `expectedVersion`, and adds one to the version.
 * Returns null when the version no longer matches: someone else saved first.
 */
export async function update(
  db: Db,
  id: string,
  expectedVersion: number,
  changes: ContactChanges,
): Promise<ContactRecord | null> {
  const params: unknown[] = [id, expectedVersion];
  const assignments = Object.entries(changes).map(([field, value]) => {
    params.push(value);
    return `${COLUMN_OF[field as keyof ContactChanges]} = $${params.length}`;
  });

  const result = await db.query<ContactRecord>(
    `UPDATE contacts c
     SET ${assignments.join(', ')}, version = version + 1, updated_at = now()
     WHERE c.id = $1 AND c.version = $2
     RETURNING ${COLUMNS}`,
    params,
  );
  return result.rows[0] ?? null;
}

/** Marks contacts as just modified (used when their tags change). */
export async function touch(db: Db, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db.query('UPDATE contacts SET updated_at = now() WHERE id = ANY($1::bigint[])', [ids]);
}

// --- building the WHERE clause -------------------------------------------------------------

/**
 * Turns the filters into SQL conditions. User input only ever goes into `params`
 * ($1, $2, ...), never into the SQL text, so it cannot inject SQL.
 */
function buildWhere(filters: ContactFilters): { clauses: string[]; params: unknown[] } {
  const clauses: string[] = [];
  const params: unknown[] = [];
  const param = (value: unknown) => `$${params.push(value)}`;

  // Search: every word must appear somewhere in search_text (name, email, phone digits).
  // The trigram index on search_text answers each LIKE '%word%'.
  for (const term of searchTerms(filters.q)) {
    clauses.push(`c.search_text LIKE ${param(`%${escapeLike(term)}%`)}`);
  }

  // Tag filter: EXISTS stops at the first matching row and uses the (tag_id, contact_id) index.
  if (filters.tagId) {
    clauses.push(
      `EXISTS (SELECT 1 FROM contact_tags ct
               WHERE ct.contact_id = c.id AND ct.tag_id = ${param(filters.tagId)})`,
    );
  }

  // Company filter: case-insensitive "starts with", which a normal index can answer.
  if (filters.company) {
    clauses.push(`lower(c.company) LIKE ${param(`${escapeLike(filters.company.toLowerCase())}%`)}`);
  }

  return { clauses, params };
}

const toWhereSql = (clauses: string[]) => (clauses.length ? `WHERE ${clauses.join(' AND ')}` : '');

const MAX_SEARCH_TERMS = 5;

/**
 * Splits what the user typed into the words to look for.
 * "(415) 555-0101" looks like a phone number, so it becomes the single term "4155550101",
 * which matches however the stored number is punctuated.
 */
export function searchTerms(q: string | undefined): string[] {
  const text = q?.trim().toLowerCase();
  if (!text) return [];

  const digits = text.replace(/\D/g, '');
  const looksLikePhone = /^\+?[\d\s().-]+$/.test(text) && digits.length >= 3;
  if (looksLikePhone) return [digits];

  return text.split(/\s+/).slice(0, MAX_SEARCH_TERMS);
}

/** % and _ are wildcards inside LIKE. Escape them so they match themselves. */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`);
