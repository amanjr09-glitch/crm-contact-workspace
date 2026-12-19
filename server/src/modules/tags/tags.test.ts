import { beforeEach, describe, expect, it } from 'vitest';
import { pool } from '../../db/pool.js';
import { activityTypes, api, insertContact, insertTag, tagContact } from '../../test/helpers.js';

const tagNames = (body: { tags: { name: string }[] }) => body.tags.map((tag) => tag.name);

describe('GET /api/tags', () => {
  it('lists every tag by name', async () => {
    await insertTag('VIP');
    await insertTag('Customer');

    const res = await api.get('/api/tags');

    expect(res.status).toBe(200);
    expect(res.body.items.map((tag: { name: string }) => tag.name)).toEqual(['Customer', 'VIP']);
  });
});

describe('POST /api/contacts/:id/tags', () => {
  let id: string;
  beforeEach(async () => {
    id = await insertContact();
  });

  it('adds a tag, creating it if it is new, and records TAG_ADDED', async () => {
    const res = await api.post(`/api/contacts/${id}/tags`).send({ name: ' VIP ' });

    expect(res.status).toBe(200);
    expect(tagNames(res.body)).toEqual(['VIP']);

    const activity = await api.get(`/api/contacts/${id}/activity`);
    expect(activity.body.items).toHaveLength(1);
    expect(activity.body.items[0]).toMatchObject({
      contactId: id,
      type: 'TAG_ADDED',
      details: { tagName: 'VIP' },
    });
  });

  it('treats tag names as case-insensitive and never adds the same tag twice', async () => {
    await api.post(`/api/contacts/${id}/tags`).send({ name: 'VIP' });

    const res = await api.post(`/api/contacts/${id}/tags`).send({ name: 'vip' });

    expect(res.status).toBe(200);
    expect(tagNames(res.body)).toEqual(['VIP']);
    expect(await activityTypes(id)).toEqual(['TAG_ADDED']);
    const tags = await pool.query('SELECT 1 FROM tags');
    expect(tags.rowCount).toBe(1);
  });

  it('does not change the contact version, so it never conflicts with an open edit form', async () => {
    const res = await api.post(`/api/contacts/${id}/tags`).send({ name: 'VIP' });

    expect(res.body.version).toBe(1);
  });

  it.each([
    ['an empty name', { name: '   ' }],
    ['a name over 30 characters', { name: 'x'.repeat(31) }],
    ['a missing name', {}],
  ])('rejects %s with 400', async (_label, body) => {
    const res = await api.post(`/api/contacts/${id}/tags`).send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 404 for a contact that does not exist', async () => {
    const res = await api.post('/api/contacts/999/tags').send({ name: 'VIP' });

    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/contacts/:id/tags/:tagId', () => {
  let id: string;
  let vip: string;
  beforeEach(async () => {
    id = await insertContact();
    vip = await insertTag('VIP');
  });

  it('removes the tag and records TAG_REMOVED', async () => {
    await tagContact(id, vip);

    const res = await api.delete(`/api/contacts/${id}/tags/${vip}`);

    expect(res.status).toBe(200);
    expect(res.body.tags).toEqual([]);
    const activity = await api.get(`/api/contacts/${id}/activity`);
    expect(activity.body.items[0]).toMatchObject({
      type: 'TAG_REMOVED',
      details: { tagId: vip, tagName: 'VIP' },
    });
  });

  it('succeeds without recording anything when the contact does not have the tag', async () => {
    const res = await api.delete(`/api/contacts/${id}/tags/${vip}`);

    expect(res.status).toBe(200);
    expect(await activityTypes(id)).toEqual([]);
  });

  it('returns 404 for a contact that does not exist', async () => {
    const res = await api.delete(`/api/contacts/999/tags/${vip}`);

    expect(res.status).toBe(404);
  });
});

describe('POST /api/contacts/bulk/tags', () => {
  it('tags many contacts at once and reports what happened to each group', async () => {
    const a = await insertContact();
    const b = await insertContact();
    const c = await insertContact();
    const lead = await insertTag('Lead');
    await tagContact(b, lead); // b already has the tag

    const res = await api
      .post('/api/contacts/bulk/tags')
      .send({ contactIds: [a, b, c, '999', a], name: 'lead' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      tag: { id: lead, name: 'Lead' },
      requested: 4, // the repeated id counts once
      added: 2,
      alreadyTagged: 1,
      notFound: ['999'],
    });

    // Only contacts that actually gained the tag get an activity entry.
    expect(await activityTypes(a)).toEqual(['TAG_ADDED']);
    expect(await activityTypes(b)).toEqual([]);
    expect(await activityTypes(c)).toEqual(['TAG_ADDED']);

    const contact = await api.get(`/api/contacts/${c}`);
    expect(tagNames(contact.body)).toEqual(['Lead']);
  });

  it.each([
    ['no contacts', { contactIds: [], name: 'Lead' }],
    [
      'more than 1000 contacts',
      { contactIds: Array.from({ length: 1001 }, (_, i) => `${i + 1}`), name: 'Lead' },
    ],
    ['an id that is not a number', { contactIds: ['abc'], name: 'Lead' }],
    ['a missing tag name', { contactIds: ['1'] }],
  ])('rejects %s with 400', async (_label, body) => {
    const res = await api.post('/api/contacts/bulk/tags').send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
