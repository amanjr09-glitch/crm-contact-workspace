import { env } from '../../config/env.js';
import { pool, withTransaction, type Db } from '../../db/pool.js';
import { toCsv } from '../../shared/csv.js';
import { AppError, fieldErrors, isUniqueViolation, notFound } from '../../shared/errors.js';
import { publish } from '../../shared/events.js';
import { recordActivity } from '../activity/activity.repository.js';
import * as tagsRepository from '../tags/tags.repository.js';
import * as contactsRepository from './contacts.repository.js';
import {
  importRowSchema,
  type ContactFilterInput,
  CreateContactInput,
  ListQuery,
  UpdateContactInput,
} from './contacts.schemas.js';
import type { Contact, ContactChanges, ContactPage, ContactRecord } from './contacts.types.js';
import { decodeCursor, encodeCursor } from './cursor.js';

/** We count matches up to this number and then report "10,000+". */
const COUNT_CAP = 10_000;

export async function listContacts(query: ListQuery): Promise<ContactPage> {
  const { limit } = query;
  // With no sort asked for, the newest contacts come first: that is what someone opening
  // the list most often wants, and it is served by the (created_at, id) index.
  const sort = query.sort ?? 'createdAt';
  const order = query.sort ? query.order : 'desc';
  const { q, tagId, company, createdFrom, createdTo, noEmail, noPhone } = query;
  const filters = { q, tagId, company, createdFrom, createdTo, noEmail, noPhone };
  const cursor = query.cursor ? decodeCursor(query.cursor, sort) : null;

  // Going back a page = read the index in the opposite direction, then flip the rows.
  const goingBack = cursor?.dir === 'prev';
  const ascending = (order === 'asc') !== goingBack;

  const [rows, count] = await Promise.all([
    // Ask for one extra row. If it comes back, there is another page in this direction.
    contactsRepository.findPage(pool, filters, {
      sort,
      ascending,
      after: cursor ?? undefined,
      limit: limit + 1,
    }),
    contactsRepository.countMatches(pool, filters, COUNT_CAP + 1),
  ]);

  const hasMore = rows.length > limit;
  const pageRows = rows.slice(0, limit);
  if (goingBack) pageRows.reverse();

  // If we arrived by going back, there is certainly a next page: the one we came from.
  // If we arrived by going forward with a cursor, there is certainly a previous page.
  const hasNext = goingBack ? true : hasMore;
  const hasPrev = goingBack ? hasMore : cursor !== null;
  const first = pageRows[0];
  const last = pageRows.at(-1);

  return {
    items: await attachTags(
      pool,
      pageRows.map(({ sortKey: _sortKey, ...contact }) => contact),
    ),
    pageInfo: {
      nextCursor:
        hasNext && last
          ? encodeCursor({ dir: 'next', sort, key: last.sortKey, id: last.id })
          : null,
      prevCursor:
        hasPrev && first
          ? encodeCursor({ dir: 'prev', sort, key: first.sortKey, id: first.id })
          : null,
    },
    total: { count: Math.min(count, COUNT_CAP), isCapped: count > COUNT_CAP },
  };
}

/** `db` lets other services read the contact inside their own transaction. */
export async function getContact(id: string, db: Db = pool): Promise<Contact> {
  const record = await contactsRepository.findById(db, id);
  if (!record) throw notFound('Contact');
  const [contact] = await attachTags(db, [record]);
  return contact!;
}

/** The only unique column is the email, so a unique violation always means this. */
const emailTaken = () =>
  new AppError(409, 'EMAIL_TAKEN', 'Another contact already uses this email.', {
    fields: { email: 'Another contact already uses this email' },
  });

/**
 * Adds a contact. Like on update, the database's UNIQUE constraint decides whether the
 * email is free, so two requests arriving together cannot both win.
 */
export async function createContact(input: CreateContactInput): Promise<Contact> {
  try {
    const record = await contactsRepository.insert(pool, input);
    publish({ type: 'contact', id: record.id });
    // A new contact has no tags yet.
    return { ...record, tags: [] };
  } catch (error) {
    if (isUniqueViolation(error)) throw emailTaken();
    throw error;
  }
}

/**
 * Updates a contact using optimistic locking.
 *
 * The client sends the `version` it loaded. If the contact has been saved by anyone
 * since then, the versions differ and we refuse with 409 instead of overwriting.
 */
export async function updateContact(id: string, input: UpdateContactInput): Promise<Contact> {
  const { version, ...requested } = input;
  let changed = false;

  const contact = await withTransaction(async (tx) => {
    // Lock the row so two saves of the same contact run one after the other.
    const current = await contactsRepository.findById(tx, id, { lock: true });
    if (!current) throw notFound('Contact');

    if (current.version !== version) {
      throw new AppError(
        409,
        'VERSION_CONFLICT',
        'This contact was changed by someone else after you opened it.',
        { current: await getContact(id, tx) },
      );
    }

    // Keep only the fields whose value is really different.
    const changes: ContactChanges = {};
    const diff: Record<string, { from: unknown; to: unknown }> = {};
    for (const [field, value] of Object.entries(requested)) {
      const key = field as keyof ContactChanges;
      if (value === undefined || value === current[key]) continue;
      Object.assign(changes, { [key]: value });
      diff[key] = { from: current[key], to: value };
    }
    if (Object.keys(changes).length === 0) return getContact(id, tx);

    try {
      await contactsRepository.update(tx, id, version, changes);
    } catch (error) {
      // The database's UNIQUE constraint is the real guard: it also holds under concurrency.
      if (isUniqueViolation(error)) throw emailTaken();
      throw error;
    }

    // Same transaction: the history can never disagree with the data.
    await recordActivity(tx, [id], 'CONTACT_UPDATED', { changes: diff });
    changed = true;
    return getContact(id, tx);
  });

  // Announced after the transaction has committed, so listeners that reload see the new data.
  if (changed) publish({ type: 'contact', id });
  return contact;
}

/** Loads the tags for a whole page of contacts with one query, instead of one query per row. */
async function attachTags(db: Db, records: ContactRecord[]): Promise<Contact[]> {
  const tagsByContact = await tagsRepository.findByContactIds(
    db,
    records.map((record) => record.id),
  );
  return records.map((record) => ({ ...record, tags: tagsByContact.get(record.id) ?? [] }));
}

/** Company names for the filter's pick list. 200 is far more than a pick list can use. */
export const listCompanies = (): Promise<string[]> => contactsRepository.findCompanies(pool, 200);

/**
 * Everything that matches the filters, as CSV text, produced one batch at a time.
 * The caller writes each piece to the response as it arrives, so the server never
 * holds the whole file in memory, whether it is 10 contacts or a million.
 */
export async function* exportContacts(filters: ContactFilterInput): AsyncGenerator<string> {
  yield toCsv([['First name', 'Last name', 'Email', 'Phone', 'Company', 'Tags', 'Created']]);

  let after: { sortName: string; id: string } | null = null;
  for (;;) {
    const rows = await contactsRepository.findForExport(pool, filters, after, env.BULK_BATCH_SIZE);
    if (rows.length === 0) return;
    yield toCsv(
      rows.map((row) => [
        row.firstName,
        row.lastName,
        row.email,
        row.phone,
        row.company,
        row.tags,
        row.created,
      ]),
    );
    // A short batch was the last one.
    if (rows.length < env.BULK_BATCH_SIZE) return;
    after = rows.at(-1)!;
  }
}

export interface ImportResult {
  created: number;
  /** Positions (from 0) of the rows skipped because their email is already used. */
  duplicates: number[];
  /** Rows that were not valid, with what is wrong in each field. */
  invalid: { index: number; fields: Record<string, string> }[];
}

/**
 * Imports a batch of contacts. Each row is judged on its own: valid new rows are created
 * (with their tags), a row whose email is already used is skipped, and an invalid row is
 * reported with the reason. One bad row never stops the others.
 *
 * ponytail: one INSERT per row (500 small statements in one transaction). If imports get
 * large, send each batch as a single INSERT ... SELECT FROM unnest(...).
 */
export async function importContacts(rows: unknown[]): Promise<ImportResult> {
  const result: ImportResult = { created: 0, duplicates: [], invalid: [] };

  await withTransaction(async (tx) => {
    // Which new contacts get which tag, collected so each tag is attached in one statement.
    // Keyed by the lower-case name, because "vip" and "VIP" are the same tag; the name is
    // kept as it was first written.
    const byTag = new Map<string, { name: string; contactIds: string[] }>();

    for (const [index, raw] of rows.entries()) {
      const parsed = importRowSchema.safeParse(raw);
      if (!parsed.success) {
        result.invalid.push({ index, fields: fieldErrors(parsed.error) });
        continue;
      }
      const { tags = [], ...contact } = parsed.data;
      const id = await contactsRepository.insertIfNew(tx, contact);
      if (!id) {
        result.duplicates.push(index);
        continue;
      }
      result.created += 1;
      for (const name of tags) {
        const entry = byTag.get(name.toLowerCase()) ?? { name, contactIds: [] };
        entry.contactIds.push(id);
        byTag.set(name.toLowerCase(), entry);
      }
    }

    for (const { name, contactIds } of byTag.values()) {
      const tag = await tagsRepository.findOrCreate(tx, name);
      await tagsRepository.attach(tx, contactIds, tag.id);
    }
  });

  if (result.created > 0) publish({ type: 'bulk' });
  return result;
}
