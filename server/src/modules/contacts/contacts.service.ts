import { pool, withTransaction, type Db } from '../../db/pool.js';
import { AppError, isUniqueViolation, notFound } from '../../shared/errors.js';
import { recordActivity } from '../activity/activity.repository.js';
import * as tagsRepository from '../tags/tags.repository.js';
import * as contactsRepository from './contacts.repository.js';
import type { ListQuery, UpdateContactInput } from './contacts.schemas.js';
import type { Contact, ContactChanges, ContactPage, ContactRecord } from './contacts.types.js';
import { decodeCursor, encodeCursor } from './cursor.js';

/** We count matches up to this number and then report "10,000+". */
const COUNT_CAP = 10_000;

export async function listContacts(query: ListQuery): Promise<ContactPage> {
  const { sort, order, limit } = query;
  const filters = { q: query.q, tagId: query.tagId, company: query.company };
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

/**
 * Updates a contact using optimistic locking.
 *
 * The client sends the `version` it loaded. If the contact has been saved by anyone
 * since then, the versions differ and we refuse with 409 instead of overwriting.
 */
export async function updateContact(id: string, input: UpdateContactInput): Promise<Contact> {
  const { version, ...requested } = input;

  return withTransaction(async (tx) => {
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
      if (isUniqueViolation(error)) {
        throw new AppError(409, 'EMAIL_TAKEN', 'Another contact already uses this email.', {
          fields: { email: 'Another contact already uses this email' },
        });
      }
      throw error;
    }

    // Same transaction: the history can never disagree with the data.
    await recordActivity(tx, [id], 'CONTACT_UPDATED', { changes: diff });
    return getContact(id, tx);
  });
}

/** Loads the tags for a whole page of contacts with one query, instead of one query per row. */
async function attachTags(db: Db, records: ContactRecord[]): Promise<Contact[]> {
  const tagsByContact = await tagsRepository.findByContactIds(
    db,
    records.map((record) => record.id),
  );
  return records.map((record) => ({ ...record, tags: tagsByContact.get(record.id) ?? [] }));
}
