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

  it('says how many contacts have each tag', async () => {
    const vip = await insertTag('VIP');
    await insertTag('Customer');
    await tagContact(await insertContact(), vip);
    await tagContact(await insertContact(), vip);

    const res = await api.get('/api/tags');

    expect(res.body.items).toEqual([
      { id: expect.any(String), name: 'Customer', contactCount: 0 },
      { id: expect.any(String), name: 'VIP', contactCount: 2 },
    ]);
  });

  it('keeps the count right as tags are added, added again and removed', async () => {
    const first = await insertContact();
    const second = await insertContact();
    const countOfVip = async () => (await api.get('/api/tags')).body.items[0].contactCount;

    await api.post('/api/contacts/bulk/tags').send({ contactIds: [first, second], name: 'VIP' });
    expect(await countOfVip()).toBe(2);

    // Adding a tag the contact already has must not count twice.
    const added = await api.post(`/api/contacts/${first}/tags`).send({ name: 'VIP' });
    expect(await countOfVip()).toBe(2);

    await api.delete(`/api/contacts/${first}/tags/${added.body.tags[0].id}`);
    expect(await countOfVip()).toBe(1);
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

describe('POST /api/contacts/bulk/tags with a filter ("select all that match")', () => {
  let acme1: string;
  let acme2: string;
  let other: string;

  beforeEach(async () => {
    acme1 = await insertContact({ firstName: 'Ann', company: 'Acme Corp' });
    acme2 = await insertContact({ firstName: 'Ben', company: 'Acme Corp' });
    other = await insertContact({ firstName: 'Cy', company: 'Globex' });
  });

  it('tags every contact the filter matches, and no others', async () => {
    const res = await api
      .post('/api/contacts/bulk/tags')
      .send({ filter: { company: 'Acme Corp' }, name: 'VIP' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ added: 2, hasMore: false });
    expect(await activityTypes(acme1)).toEqual(['TAG_ADDED']);
    expect(await activityTypes(acme2)).toEqual(['TAG_ADDED']);
    expect(await activityTypes(other)).toEqual([]);
  });

  it('with an empty filter, tags everyone', async () => {
    const res = await api.post('/api/contacts/bulk/tags').send({ filter: {}, name: 'VIP' });

    expect(res.body.added).toBe(3);
  });

  it('works through a large selection in batches, saying when there is more to do', async () => {
    // The test configuration sets the batch size to 5. Six contacts match here.
    for (let i = 0; i < 4; i++) await insertContact({ company: 'Acme Corp' });
    const tagAll = () =>
      api.post('/api/contacts/bulk/tags').send({ filter: { company: 'Acme Corp' }, name: 'VIP' });

    const first = await tagAll();
    expect(first.body).toMatchObject({ added: 5, hasMore: true });

    // The same request again continues with the contacts that do not have the tag yet.
    const second = await tagAll();
    expect(second.body).toMatchObject({ added: 1, hasMore: false });

    // Once everyone has it, there is nothing left to do.
    const third = await tagAll();
    expect(third.body).toMatchObject({ added: 0, hasMore: false });
    expect(await activityTypes(acme1)).toEqual(['TAG_ADDED']);
  });

  it.each([
    ['both a list of ids and a filter', { contactIds: ['1'], filter: {}, name: 'VIP' }],
    ['neither a list of ids nor a filter', { name: 'VIP' }],
    ['a filter with an unknown field', { filter: { colour: 'red' }, name: 'VIP' }],
  ])('rejects %s', async (_label, body) => {
    const res = await api.post('/api/contacts/bulk/tags').send(body);

    expect(res.status).toBe(400);
  });
});
