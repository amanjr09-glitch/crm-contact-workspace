import request from 'supertest';
import { createApp } from '../app.js';
import { pool } from '../db/pool.js';
import { attach } from '../modules/tags/tags.repository.js';

/** Makes real HTTP requests against the Express app. */
export const api = request(createApp());

export async function resetDb() {
  await pool.query('TRUNCATE contacts, tags, contact_tags, activities RESTART IDENTITY CASCADE');
}

interface ContactFixture {
  firstName?: string;
  lastName?: string;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  createdAt?: string;
}

/** Inserts a contact straight into the database and returns its id. */
export async function insertContact(fixture: ContactFixture = {}): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO contacts (first_name, last_name, email, phone, company, created_at)
     VALUES ($1, $2, $3, $4, $5, coalesce($6::timestamptz, now()))
     RETURNING id`,
    [
      fixture.firstName ?? 'Test',
      fixture.lastName ?? 'Contact',
      fixture.email ?? null,
      fixture.phone ?? null,
      fixture.company ?? null,
      fixture.createdAt ?? null,
    ],
  );
  return result.rows[0]!.id;
}

export async function insertTag(name: string): Promise<string> {
  const result = await pool.query<{ id: string }>(
    'INSERT INTO tags (name) VALUES ($1) RETURNING id',
    [name],
  );
  return result.rows[0]!.id;
}

/** Uses the real repository function, so the tag's contact count stays correct. */
export async function tagContact(contactId: string, tagId: string) {
  await attach(pool, [contactId], tagId);
}

/** Activity types for a contact, newest first, read through the API. */
export async function activityTypes(contactId: string): Promise<string[]> {
  const res = await api.get(`/api/contacts/${contactId}/activity`);
  return res.body.items.map((item: { type: string }) => item.type);
}
