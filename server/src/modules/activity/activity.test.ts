import { describe, expect, it } from 'vitest';
import { activityTypes, api, insertContact } from '../../test/helpers.js';

describe('GET /api/contacts/:id/activity', () => {
  it('returns the activity of one contact, newest first', async () => {
    const id = await insertContact();
    const other = await insertContact();
    await api.post(`/api/contacts/${id}/tags`).send({ name: 'VIP' });
    await api.patch(`/api/contacts/${id}`).send({ version: 1, firstName: 'Changed' });
    await api.post(`/api/contacts/${other}/tags`).send({ name: 'Lead' });

    expect(await activityTypes(id)).toEqual(['CONTACT_UPDATED', 'TAG_ADDED']);
  });

  it('returns only as many entries as the limit asks for', async () => {
    const id = await insertContact();
    for (const name of ['One', 'Two', 'Three']) {
      await api.post(`/api/contacts/${id}/tags`).send({ name });
    }

    const res = await api.get(`/api/contacts/${id}/activity`).query({ limit: 2 });

    expect(res.body.items).toHaveLength(2);
    expect(res.body.items[0].details.tagName).toBe('Three');
  });

  it('returns 404 for a contact that does not exist', async () => {
    const res = await api.get('/api/contacts/999/activity');

    expect(res.status).toBe(404);
  });

  it('rejects a limit above 100', async () => {
    const id = await insertContact();

    const res = await api.get(`/api/contacts/${id}/activity`).query({ limit: 500 });

    expect(res.status).toBe(400);
  });
});

describe('GET /api/activity', () => {
  it('lists the changes to every contact, newest first, with each contact name', async () => {
    const ann = await insertContact({ firstName: 'Ann', lastName: 'Lee' });
    const ben = await insertContact({ firstName: 'Ben', lastName: 'Ray' });
    await api.post(`/api/contacts/${ann}/tags`).send({ name: 'VIP' });
    await api.patch(`/api/contacts/${ben}`).send({ version: 1, company: 'Acme' });

    const res = await api.get('/api/activity');

    expect(res.status).toBe(200);
    expect(res.body.items).toMatchObject([
      { contactId: ben, contactName: 'Ben Ray', type: 'CONTACT_UPDATED' },
      { contactId: ann, contactName: 'Ann Lee', type: 'TAG_ADDED', details: { tagName: 'VIP' } },
    ]);
    expect(res.body.nextBefore).toBeNull();
  });

  it('pages backwards through older changes with "before"', async () => {
    const id = await insertContact();
    for (const name of ['One', 'Two', 'Three']) {
      await api.post(`/api/contacts/${id}/tags`).send({ name });
    }

    const first = await api.get('/api/activity').query({ limit: 2 });
    const second = await api
      .get('/api/activity')
      .query({ limit: 2, before: first.body.nextBefore });

    const tagNames = (res: typeof first) =>
      res.body.items.map((item: { details: { tagName: string } }) => item.details.tagName);
    expect(tagNames(first)).toEqual(['Three', 'Two']);
    expect(tagNames(second)).toEqual(['One']);
    expect(second.body.nextBefore).toBeNull();
  });

  it('rejects a limit above 100', async () => {
    expect((await api.get('/api/activity').query({ limit: 500 })).status).toBe(400);
  });
});
