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
