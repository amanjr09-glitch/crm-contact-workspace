import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { pool } from './db/pool.js';
import { eventsRouter } from './shared/events.routes.js';
import { activityRouter, workspaceActivityRouter } from './modules/activity/activity.routes.js';
import { companiesRouter, contactsRouter } from './modules/contacts/contacts.routes.js';
import { contactTagsRouter, tagsRouter } from './modules/tags/tags.routes.js';
import { errorHandler, notFoundHandler } from './shared/error-handler.js';

export function createApp() {
  const app = express();

  app.use(cors({ origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()) }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  });

  // contactTagsRouter goes first so "/contacts/bulk/tags" is not read as a contact id.
  app.use('/api/contacts', contactTagsRouter);
  app.use('/api/contacts', activityRouter);
  app.use('/api/activity', workspaceActivityRouter);
  app.use('/api/contacts', contactsRouter);
  app.use('/api/tags', tagsRouter);
  app.use('/api/events', eventsRouter);
  app.use('/api/companies', companiesRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
