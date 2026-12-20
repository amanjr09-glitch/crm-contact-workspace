import { env } from '../../config/env.js';
import { pool, withTransaction } from '../../db/pool.js';
import { notFound } from '../../shared/errors.js';
import { publish } from '../../shared/events.js';
import { recordActivity } from '../activity/activity.repository.js';
import * as contactsRepository from '../contacts/contacts.repository.js';
import type { ContactFilterInput } from '../contacts/contacts.schemas.js';
import { getContact } from '../contacts/contacts.service.js';
import type { Contact, Tag, TagWithCount } from '../contacts/contacts.types.js';
import * as tagsRepository from './tags.repository.js';

/**
 * Tag changes do not use the contact's version number. Adding or removing a tag is a
 * set operation: two people tagging the same contact both succeed and nothing is lost,
 * so there is no overwrite to protect against.
 */

export const listTags = (): Promise<TagWithCount[]> => tagsRepository.findAll(pool);

export async function addTagToContact(contactId: string, name: string): Promise<Contact> {
  let changed = false;
  const contact = await withTransaction(async (tx) => {
    if (!(await contactsRepository.findById(tx, contactId))) throw notFound('Contact');

    const tag = await tagsRepository.findOrCreate(tx, name);
    const added = await tagsRepository.attach(tx, [contactId], tag.id);

    // Adding a tag the contact already has is fine, and is not news.
    if (added.length > 0) {
      await contactsRepository.touch(tx, added);
      await recordActivity(tx, added, 'TAG_ADDED', { tagId: tag.id, tagName: tag.name });
      changed = true;
    }
    return getContact(contactId, tx);
  });
  if (changed) publish({ type: 'contact', id: contactId });
  return contact;
}

export async function removeTagFromContact(contactId: string, tagId: string): Promise<Contact> {
  let changed = false;
  const contact = await withTransaction(async (tx) => {
    if (!(await contactsRepository.findById(tx, contactId))) throw notFound('Contact');

    const tag = await tagsRepository.findById(tx, tagId);
    if (tag && (await tagsRepository.detach(tx, contactId, tagId))) {
      await contactsRepository.touch(tx, [contactId]);
      await recordActivity(tx, [contactId], 'TAG_REMOVED', { tagId: tag.id, tagName: tag.name });
      changed = true;
    }
    return getContact(contactId, tx);
  });
  if (changed) publish({ type: 'contact', id: contactId });
  return contact;
}

export interface BulkTagResult {
  tag: Tag;
  /** How many different contacts were asked for. */
  requested: number;
  added: number;
  alreadyTagged: number;
  /** Ids that do not exist (for example, deleted since the page loaded). */
  notFound: string[];
}

/**
 * Gives one tag to many contacts. Everything happens in one transaction with a fixed
 * number of queries, whether it is 2 contacts or 1,000.
 */
export async function bulkAddTag(contactIds: string[], name: string): Promise<BulkTagResult> {
  const ids = [...new Set(contactIds)];

  const result = await withTransaction(async (tx) => {
    const tag = await tagsRepository.findOrCreate(tx, name);
    const existing = await contactsRepository.findExistingIds(tx, ids);
    const added = await tagsRepository.attach(tx, existing, tag.id);

    await contactsRepository.touch(tx, added);
    await recordActivity(tx, added, 'TAG_ADDED', { tagId: tag.id, tagName: tag.name });

    const existingSet = new Set(existing);
    return {
      tag,
      requested: ids.length,
      added: added.length,
      alreadyTagged: existing.length - added.length,
      notFound: ids.filter((id) => !existingSet.has(id)),
    };
  });
  // One announcement for the whole batch, however many contacts it touched.
  if (result.added > 0) publish({ type: 'bulk' });
  return result;
}

/**
 * "Select all that match": gives one tag to the contacts the filters match, one batch
 * per request.
 *
 * Tagging writes three rows per contact (the link, the activity entry and the contact's
 * updated time), so tagging a million contacts in one transaction would hold locks for
 * minutes. Instead each request tags the next batch of contacts that do not have the
 * tag yet, and says whether any are left. The client simply repeats the same request
 * until `hasMore` is false. Repeating is always safe: a contact is never tagged twice.
 */
export async function bulkAddTagByFilter(
  filters: ContactFilterInput,
  name: string,
): Promise<BulkTagResult & { hasMore: boolean }> {
  const tag = await tagsRepository.findOrCreate(pool, name);
  // One id more than a batch: getting it back means there is more to do after this.
  const ids = await contactsRepository.findMatchingIds(
    pool,
    { ...filters, withoutTagId: tag.id },
    env.BULK_BATCH_SIZE + 1,
  );
  const batch = ids.slice(0, env.BULK_BATCH_SIZE);
  return { ...(await bulkAddTag(batch, name)), hasMore: ids.length > batch.length };
}
