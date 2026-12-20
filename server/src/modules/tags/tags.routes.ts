import { Router } from 'express';
import { z } from 'zod';
import { idParamsSchema, idSchema, tagNameSchema } from '../../shared/schemas.js';
import { filterSchema } from '../contacts/contacts.schemas.js';
import * as tagsService from './tags.service.js';

const addTagSchema = z.object({ name: tagNameSchema });

const removeTagParamsSchema = z.object({ id: idSchema, tagId: idSchema });

/**
 * Two ways to say which contacts: a list of ids (rows ticked on a page), or the list's
 * filters ("select all that match"). Exactly one of them must be given.
 */
const bulkAddTagSchema = z
  .strictObject({
    contactIds: z
      .array(idSchema)
      .min(1, 'Select at least one contact')
      .max(1000, 'You can tag at most 1000 contacts at once')
      .optional(),
    filter: filterSchema.optional(),
    name: tagNameSchema,
  })
  .refine((body) => (body.contactIds === undefined) !== (body.filter === undefined), {
    error: 'Send either contactIds or filter',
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
  const { contactIds, filter, name } = bulkAddTagSchema.parse(req.body);
  res.json(
    contactIds
      ? await tagsService.bulkAddTag(contactIds, name)
      : await tagsService.bulkAddTagByFilter(filter!, name),
  );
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
