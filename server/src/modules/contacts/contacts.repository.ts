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
  c.avatar_url AS "avatarUrl",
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
/** Must match the expression of the index contacts_sort_company_idx exactly. */
const COMPANY_KEY = `(coalesce(lower(c.company), '') COLLATE "C")`;

const SORTS: Record<SortField, { column: string; key: string; cast: string }> = {
  name: { column: 'c.sort_name', key: 'c.sort_name', cast: 'text' },
  company: { column: COMPANY_KEY, key: COMPANY_KEY, cast: 'text' },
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

/**
 * Counts every matching contact.
 * ponytail: an exact count reads every match, so it gets slower as the table grows. With
 * millions of rows and a broad filter, cap it again or use the planner's estimate.
 */
export async function countMatches(db: Db, filters: ContactFilters): Promise<number> {
  const { clauses, params } = buildWhere(filters);
  const result = await db.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM contacts c ${toWhereSql(clauses)}`,
    params,
  );
  return result.rows[0]!.count;
}

/** The ids of the contacts that match, at most `limit` of them. */
export async function findMatchingIds(
  db: Db,
  filters: ContactFilters,
  limit: number,
): Promise<string[]> {
  const { clauses, params } = buildWhere(filters);
  params.push(limit);
  const result = await db.query<{ id: string }>(
    `SELECT c.id FROM contacts c ${toWhereSql(clauses)} LIMIT $${params.length}`,
    params,
  );
  return result.rows.map((row) => row.id);
}

export interface ExportRow {
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  /** All of the contact's tags in one text, for example "Lead; VIP". */
  tags: string | null;
  /** The day it was created, as "2026-01-31". */
  created: string;
}

/**
 * One batch of the export: the matching contacts with their tags, sorted by name.
 * `after` is the last row of the previous batch, so each batch starts where the last
 * one ended (the same keyset idea as the list's cursor), however long the export is.
 */
export async function findForExport(
  db: Db,
  filters: ContactFilters,
  after: { sortName: string; id: string } | null,
  limit: number,
): Promise<Array<ExportRow & { sortName: string; id: string }>> {
  const { clauses, params } = buildWhere(filters);
  if (after) {
    params.push(after.sortName, after.id);
    clauses.push(`(c.sort_name, c.id) > ($${params.length - 1}::text, $${params.length}::bigint)`);
  }
  params.push(limit);
  const result = await db.query<ExportRow & { sortName: string; id: string }>(
    `SELECT c.id, c.sort_name AS "sortName",
            c.first_name AS "firstName", c.last_name AS "lastName", c.email, c.phone, c.company,
            to_char(c.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS created,
            (SELECT string_agg(t.name, '; ' ORDER BY lower(t.name))
             FROM contact_tags ct JOIN tags t ON t.id = ct.tag_id
             WHERE ct.contact_id = c.id) AS tags
     FROM contacts c
     ${toWhereSql(clauses)}
     ORDER BY c.sort_name, c.id
     LIMIT $${params.length}`,
    params,
  );
  return result.rows;
}

/** Adds a contact. Missing optional fields are stored as NULL. Returns the new row. */
export async function insert(
  db: Db,
  contact: { firstName: string; lastName: string } & ContactChanges,
): Promise<ContactRecord> {
  const result = await db.query<ContactRecord>(
    `INSERT INTO contacts AS c (first_name, last_name, email, phone, company)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${COLUMNS}`,
    [
      contact.firstName,
      contact.lastName,
      contact.email ?? null,
      contact.phone ?? null,
      contact.company ?? null,
    ],
  );
  return result.rows[0]!;
}

/**
 * Adds a contact unless its email is already used. Returns the new id, or null when the
 * row was skipped. ON CONFLICT DO NOTHING lets the database decide, so a duplicate does
 * not abort the transaction the rest of the import is running in.
 */
export async function insertIfNew(
  db: Db,
  contact: { firstName: string; lastName: string } & ContactChanges,
): Promise<string | null> {
  const result = await db.query<{ id: string }>(
    `INSERT INTO contacts (first_name, last_name, email, phone, company)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (email) DO NOTHING
     RETURNING id`,
    [
      contact.firstName,
      contact.lastName,
      contact.email ?? null,
      contact.phone ?? null,
      contact.company ?? null,
    ],
  );
  return result.rows[0]?.id ?? null;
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
 * The instant a day ("2026-01-31") starts in a time zone, `plusDays` days later.
 * Worked out here, not in SQL, because browsers send old zone names such as "Asia/Calcutta"
 * that a database's own zone list may not have.
 */
function startOfDay(day: string, timeZone: string, plusDays: number): Date {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  const wallClock = Date.UTC(year, month - 1, date + plusDays);
  const clock = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });
  /** How far the zone's clock is ahead of UTC at that instant, in milliseconds. */
  const offsetAt = (instant: number) => {
    const part = Object.fromEntries(
      clock.formatToParts(instant).map(({ type, value }) => [type, Number(value)]),
    ) as Record<string, number>;
    const shown = Date.UTC(part.year!, part.month! - 1, part.day, part.hour, part.minute, part.second);
    return shown - instant;
  };
  // The offset is looked up twice because it can change (daylight saving) near midnight.
  return new Date(wallClock - offsetAt(wallClock - offsetAt(wallClock)));
}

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

  // Created between two days. "< the day after createdTo" includes the whole last day.
  // A day starts at midnight in the viewer's time zone, so the filter agrees with the dates
  // they see. The right-hand side is a constant, so the created_at index is still used.
  const midnight = (day: string, plusDays: number) =>
    param(startOfDay(day, filters.timeZone ?? 'UTC', plusDays));
  if (filters.createdFrom) clauses.push(`c.created_at >= ${midnight(filters.createdFrom, 0)}`);
  if (filters.createdTo) clauses.push(`c.created_at < ${midnight(filters.createdTo, 1)}`);

  // Used when tagging everyone in batches: skip the contacts that already have the tag.
  if (filters.withoutTagId) {
    clauses.push(
      `NOT EXISTS (SELECT 1 FROM contact_tags ct
                   WHERE ct.contact_id = c.id AND ct.tag_id = ${param(filters.withoutTagId)})`,
    );
  }

  // Contacts with a missing detail, for finding records that need cleaning up.
  if (filters.noEmail) clauses.push('c.email IS NULL');
  if (filters.noPhone) clauses.push('c.phone IS NULL');

  return { clauses, params };
}

/**
 * Every company name once, in order, for the filter's pick list.
 *
 * A plain SELECT DISTINCT would read every contact (a million rows for a few dozen
 * names). This walks the company index instead: take the first name, then jump straight
 * to the first name after it, and so on, until there is none. That is one small index
 * lookup per company. "~<~" and "~>~" are the "before" and "after" of the index
 * contacts_company_idx.
 */
export async function findCompanies(db: Db, limit: number): Promise<string[]> {
  const result = await db.query<{ name: string }>(
    `WITH RECURSIVE walk AS (
       (SELECT lower(company) AS key, company AS name
        FROM contacts
        ORDER BY lower(company) USING ~<~
        LIMIT 1)
       UNION ALL
       SELECT next.key, next.name
       FROM walk
       CROSS JOIN LATERAL (
         SELECT lower(c.company) AS key, c.company AS name
         FROM contacts c
         WHERE lower(c.company) ~>~ walk.key
         ORDER BY lower(c.company) USING ~<~
         LIMIT 1
       ) next
     )
     SELECT name FROM walk WHERE name IS NOT NULL LIMIT $1`,
    [limit],
  );
  return result.rows.map((row) => row.name);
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
