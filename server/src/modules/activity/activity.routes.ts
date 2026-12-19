import { Router } from 'express';
import { z } from 'zod';
import { idParamsSchema } from '../../shared/schemas.js';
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
