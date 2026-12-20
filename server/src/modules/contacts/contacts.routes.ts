import { Router } from 'express';
import { idParamsSchema } from '../../shared/schemas.js';
import {
  createContactSchema,
  filterSchema,
  importSchema,
  listQuerySchema,
  updateContactSchema,
} from './contacts.schemas.js';
import * as contactsService from './contacts.service.js';

/**
 * Routes only translate HTTP to function calls: validate the input, call the service,
 * send the result. A failed `parse` throws, and the error handler turns it into a 400.
 */
export const contactsRouter = Router();

// GET /api/contacts?q=&tagId=&company=&createdFrom=&createdTo=&noEmail=&noPhone=
//                   &sort=&order=&limit=&cursor=
contactsRouter.get('/', async (req, res) => {
  const query = listQuerySchema.parse(req.query);
  res.json(await contactsService.listContacts(query));
});

// POST /api/contacts
contactsRouter.post('/', async (req, res) => {
  const input = createContactSchema.parse(req.body);
  res.status(201).json(await contactsService.createContact(input));
});

// POST /api/contacts/import
contactsRouter.post('/import', async (req, res) => {
  const { contacts } = importSchema.parse(req.body);
  res.json(await contactsService.importContacts(contacts));
});

// GET /api/contacts/export?q=&tagId=&company=&createdFrom=&createdTo=&noEmail=&noPhone=
// Declared before "/:id" so "export" is not read as a contact id.
contactsRouter.get('/export', async (req, res) => {
  const filters = filterSchema.parse(req.query);
  const today = new Date().toISOString().slice(0, 10);
  res.type('text/csv').attachment(`contacts-${today}.csv`);
  // Send each batch as soon as it is ready instead of building the whole file first.
  for await (const chunk of contactsService.exportContacts(filters)) res.write(chunk);
  res.end();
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

export const companiesRouter = Router();

// GET /api/companies
companiesRouter.get('/', async (_req, res) => {
  res.json({ items: await contactsService.listCompanies() });
});
