import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { idParamsSchema, idSchema } from '../../shared/schemas.js';
import { findWorkspaceActivity } from './activity.repository.js';
import { getRecentActivity } from './activity.service.js';

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const activityRouter = Router();

// GET /api/contacts/:id/activity
activityRouter.get('/:id/activity', async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  const { limit } = querySchema.parse(req.query);
  res.json({ items: await getRecentActivity(id, limit) });
});

/** The feed of every contact's changes, mounted at /api/activity. */
export const workspaceActivityRouter = Router();

// GET /api/activity?limit=50&before=<activity id>
workspaceActivityRouter.get('/', async (req, res) => {
  const { limit, before } = querySchema.extend({ before: idSchema.optional() }).parse(req.query);
  // One row more than asked for tells us whether an older page exists.
  const rows = await findWorkspaceActivity(pool, before, limit + 1);
  const items = rows.slice(0, limit);
  res.json({ items, nextBefore: rows.length > limit ? items.at(-1)!.id : null });
});
