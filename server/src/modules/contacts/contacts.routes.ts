import { Router } from 'express';
import { idParamsSchema } from '../../shared/schemas.js';
import { listQuerySchema, updateContactSchema } from './contacts.schemas.js';
import * as contactsService from './contacts.service.js';

/**
 * Routes only translate HTTP to function calls: validate the input, call the service,
 * send the result. A failed `parse` throws, and the error handler turns it into a 400.
 */
export const contactsRouter = Router();

// GET /api/contacts?q=&tagId=&company=&sort=&order=&limit=&cursor=
contactsRouter.get('/', async (req, res) => {
  const query = listQuerySchema.parse(req.query);
  res.json(await contactsService.listContacts(query));
});

// GET /api/contacts/:id
contactsRouter.get('/:id', async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  res.json(await contactsService.getContact(id));
});

// PATCH /api/contacts/:id
contactsRouter.patch('/:id', async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  const input = updateContactSchema.parse(req.body);
  res.json(await contactsService.updateContact(id, input));
});
