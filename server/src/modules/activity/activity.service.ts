import { pool } from '../../db/pool.js';
import { notFound } from '../../shared/errors.js';
import * as contactsRepository from '../contacts/contacts.repository.js';
import { findRecentActivity, type Activity } from './activity.repository.js';

export async function getRecentActivity(contactId: string, limit: number): Promise<Activity[]> {
  const contact = await contactsRepository.findById(pool, contactId);
  if (!contact) throw notFound('Contact');
  return findRecentActivity(pool, contactId, limit);
}
