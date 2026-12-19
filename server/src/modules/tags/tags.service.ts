import { pool, withTransaction } from '../../db/pool.js';
import { notFound } from '../../shared/errors.js';
import { recordActivity } from '../activity/activity.repository.js';
import * as contactsRepository from '../contacts/contacts.repository.js';
import { getContact } from '../contacts/contacts.service.js';
import type { Contact, Tag } from '../contacts/contacts.types.js';
import * as tagsRepository from './tags.repository.js';

/**
 * Tag changes do not use the contact's version number. Adding or removing a tag is a
 * set operation: two people tagging the same contact both succeed and nothing is lost,
 * so there is no overwrite to protect against.
 */

export const listTags = (): Promise<Tag[]> => tagsRepository.findAll(pool);

export async function addTagToContact(contactId: string, name: string): Promise<Contact> {
  return withTransaction(async (tx) => {
    if (!(await contactsRepository.findById(tx, contactId))) throw notFound('Contact');

    const tag = await tagsRepository.findOrCreate(tx, name);
    const added = await tagsRepository.attach(tx, [contactId], tag.id);

    // Adding a tag the contact already has is fine, and is not news.
    if (added.length > 0) {
      await contactsRepository.touch(tx, added);
      await recordActivity(tx, added, 'TAG_ADDED', { tagId: tag.id, tagName: tag.name });
    }
    return getContact(contactId, tx);
  });
}

export async function removeTagFromContact(contactId: string, tagId: string): Promise<Contact> {
  return withTransaction(async (tx) => {
    if (!(await contactsRepository.findById(tx, contactId))) throw notFound('Contact');

    const tag = await tagsRepository.findById(tx, tagId);
    if (tag && (await tagsRepository.detach(tx, contactId, tagId))) {
      await contactsRepository.touch(tx, [contactId]);
      await recordActivity(tx, [contactId], 'TAG_REMOVED', { tagId: tag.id, tagName: tag.name });
    }
    return getContact(contactId, tx);
  });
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

  return withTransaction(async (tx) => {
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
}
