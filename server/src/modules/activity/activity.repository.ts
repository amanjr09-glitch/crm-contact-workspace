import type { Db } from '../../db/pool.js';

export type ActivityType = 'CONTACT_UPDATED' | 'TAG_ADDED' | 'TAG_REMOVED';

export interface Activity {
  id: string;
  contactId: string;
  type: ActivityType;
  details: Record<string, unknown>;
  createdAt: Date;
}

/**
 * Writes one activity row per contact. Callers pass their transaction as `db`,
 * so the activity is saved only if the change it describes is saved too.
 */
export async function recordActivity(
  db: Db,
  contactIds: string[],
  type: ActivityType,
  details: Record<string, unknown>,
): Promise<void> {
  if (contactIds.length === 0) return;
  await db.query(
    `INSERT INTO activities (contact_id, type, details)
     SELECT contact_id, $2, $3::jsonb
     FROM unnest($1::bigint[]) AS contact_id`,
    [contactIds, type, JSON.stringify(details)],
  );
}

export async function findRecentActivity(
  db: Db,
  contactId: string,
  limit: number,
): Promise<Activity[]> {
  const result = await db.query(
    `SELECT id, contact_id AS "contactId", type, details, created_at AS "createdAt"
     FROM activities
     WHERE contact_id = $1
     ORDER BY id DESC
     LIMIT $2`,
    [contactId, limit],
  );
  return result.rows;
}

/** An activity with the name of the contact it happened to, for the workspace-wide feed. */
export interface ActivityWithContact extends Activity {
  contactName: string;
}

/**
 * The newest changes across every contact. Ids only grow, so "newest first" is the
 * primary key read backwards, and "older than this one" (`before`) is a jump into that
 * same index: every page costs the same however many rows the table holds.
 */
export async function findWorkspaceActivity(
  db: Db,
  before: string | undefined,
  limit: number,
): Promise<ActivityWithContact[]> {
  const result = await db.query(
    `SELECT a.id, a.contact_id AS "contactId", a.type, a.details, a.created_at AS "createdAt",
            c.first_name || ' ' || c.last_name AS "contactName"
     FROM activities a
     JOIN contacts c ON c.id = a.contact_id
     WHERE $1::bigint IS NULL OR a.id < $1
     ORDER BY a.id DESC
     LIMIT $2`,
    [before ?? null, limit],
  );
  return result.rows;
}
