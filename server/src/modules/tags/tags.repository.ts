import type { Db } from '../../db/pool.js';
import type { Tag } from '../contacts/contacts.types.js';

export async function findAll(db: Db): Promise<Tag[]> {
  const result = await db.query<Tag>('SELECT id, name FROM tags ORDER BY lower(name)');
  return result.rows;
}

export async function findById(db: Db, id: string): Promise<Tag | null> {
  const result = await db.query<Tag>('SELECT id, name FROM tags WHERE id = $1', [id]);
  return result.rows[0] ?? null;
}

/**
 * Returns the tag with this name, creating it if needed. Names are case-insensitive.
 * "DO UPDATE SET name = tags.name" changes nothing; it is there so RETURNING also
 * gives us the row when the tag already existed.
 */
export async function findOrCreate(db: Db, name: string): Promise<Tag> {
  const result = await db.query<Tag>(
    `INSERT INTO tags (name) VALUES ($1)
     ON CONFLICT (lower(name)) DO UPDATE SET name = tags.name
     RETURNING id, name`,
    [name],
  );
  return result.rows[0]!;
}

/** Tags for many contacts in one query, grouped by contact id. */
export async function findByContactIds(db: Db, contactIds: string[]): Promise<Map<string, Tag[]>> {
  const byContact = new Map<string, Tag[]>();
  if (contactIds.length === 0) return byContact;

  const result = await db.query<Tag & { contactId: string }>(
    `SELECT ct.contact_id AS "contactId", t.id, t.name
     FROM contact_tags ct
     JOIN tags t ON t.id = ct.tag_id
     WHERE ct.contact_id = ANY($1::bigint[])
     ORDER BY lower(t.name)`,
    [contactIds],
  );
  for (const { contactId, ...tag } of result.rows) {
    const tags = byContact.get(contactId) ?? [];
    tags.push(tag);
    byContact.set(contactId, tags);
  }
  return byContact;
}

/**
 * Gives the tag to every listed contact in one statement.
 * Ids that do not exist are skipped by the SELECT, and contacts that already have the tag
 * are skipped by ON CONFLICT. Returns the ids of the contacts that actually gained it.
 */
export async function attach(db: Db, contactIds: string[], tagId: string): Promise<string[]> {
  const result = await db.query<{ contactId: string }>(
    `INSERT INTO contact_tags (contact_id, tag_id)
     SELECT c.id, $2 FROM contacts c WHERE c.id = ANY($1::bigint[])
     ON CONFLICT DO NOTHING
     RETURNING contact_id AS "contactId"`,
    [contactIds, tagId],
  );
  return result.rows.map((row) => row.contactId);
}

/** Returns true if the contact had the tag. */
export async function detach(db: Db, contactId: string, tagId: string): Promise<boolean> {
  const result = await db.query('DELETE FROM contact_tags WHERE contact_id = $1 AND tag_id = $2', [
    contactId,
    tagId,
  ]);
  return result.rowCount === 1;
}
