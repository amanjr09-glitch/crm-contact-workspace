import { Router } from 'express';
import { z } from 'zod';
import { idParamsSchema, idSchema, tagNameSchema } from '../../shared/schemas.js';
import * as tagsService from './tags.service.js';

const addTagSchema = z.object({ name: tagNameSchema });

const removeTagParamsSchema = z.object({ id: idSchema, tagId: idSchema });

const bulkAddTagSchema = z.object({
  contactIds: z
    .array(idSchema)
    .min(1, 'Select at least one contact')
    .max(1000, 'You can tag at most 1000 contacts at once'),
  name: tagNameSchema,
});

/** Mounted at /api/tags */
export const tagsRouter = Router();

// GET /api/tags
tagsRouter.get('/', async (_req, res) => {
  res.json({ items: await tagsService.listTags() });
});

/** Mounted at /api/contacts */
export const contactTagsRouter = Router();

// POST /api/contacts/bulk/tags
contactTagsRouter.post('/bulk/tags', async (req, res) => {
  const { contactIds, name } = bulkAddTagSchema.parse(req.body);
  res.json(await tagsService.bulkAddTag(contactIds, name));
});

// POST /api/contacts/:id/tags
contactTagsRouter.post('/:id/tags', async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  const { name } = addTagSchema.parse(req.body);
  res.json(await tagsService.addTagToContact(id, name));
});

// DELETE /api/contacts/:id/tags/:tagId
contactTagsRouter.delete('/:id/tags/:tagId', async (req, res) => {
  const { id, tagId } = removeTagParamsSchema.parse(req.params);
  res.json(await tagsService.removeTagFromContact(id, tagId));
});
