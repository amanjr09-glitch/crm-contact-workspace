import { beforeEach, describe, expect, it } from 'vitest';
import { activityTypes, api, insertContact, insertTag, tagContact } from '../../test/helpers.js';

type Item = { id: string; firstName: string; lastName: string };
const names = (items: Item[]) => items.map((item) => `${item.firstName} ${item.lastName}`);

describe('GET /api/contacts', () => {
  let alice: string;
  let bob: string;
  let carol: string;

  beforeEach(async () => {
    alice = await insertContact({
      firstName: 'Alice',
      lastName: 'Johnson',
      email: 'alice@acme.com',
      phone: '+1 (415) 555-0101',
      company: 'Acme Corp',
      createdAt: '2024-01-01T00:00:00Z',
    });
    bob = await insertContact({
      firstName: 'Bob',
      lastName: 'Smith',
      email: 'bob@globex.com',
      phone: '020 7946 0958',
      company: 'Globex',
      createdAt: '2024-03-01T00:00:00Z',
    });
    carol = await insertContact({
      firstName: 'Carol',
      lastName: 'Jones',
      company: 'ACME Labs',
      createdAt: '2024-02-01T00:00:00Z',
    });
  });

  it('returns contacts with their tags, sorted by name by default', async () => {
    const vip = await insertTag('VIP');
    await tagContact(alice, vip);

    const res = await api.get('/api/contacts');

    expect(res.status).toBe(200);
    expect(names(res.body.items)).toEqual(['Alice Johnson', 'Bob Smith', 'Carol Jones']);
    expect(res.body.items[0]).toMatchObject({
      id: alice,
      email: 'alice@acme.com',
      phone: '+1 (415) 555-0101',
      company: 'Acme Corp',
      version: 1,
      tags: [{ id: vip, name: 'VIP' }],
    });
    expect(res.body.items[1].tags).toEqual([]);
    expect(res.body.total).toEqual({ count: 3, isCapped: false });
  });

  it.each([
    ['part of a name', 'ali', ['Alice Johnson']],
    ['a name in any case', 'SMITH', ['Bob Smith']],
    ['words in any order', 'johnson alice', ['Alice Johnson']],
    ['part of an email', 'globex.com', ['Bob Smith']],
    ['phone digits', '4155550101', ['Alice Johnson']],
    ['a phone number typed with punctuation', '(415) 555', ['Alice Johnson']],
    ['something nobody matches', 'zzz', []],
    ['a % sign, which is not a wildcard', '%', []],
  ])('searches by %s', async (_label, q, expected) => {
    const res = await api.get('/api/contacts').query({ q });

    expect(res.status).toBe(200);
    expect(names(res.body.items)).toEqual(expected);
    expect(res.body.total.count).toBe(expected.length);
  });

  it('filters by tag', async () => {
    const lead = await insertTag('Lead');
    await tagContact(bob, lead);
    await tagContact(carol, lead);

    const res = await api.get('/api/contacts').query({ tagId: lead });

    expect(names(res.body.items)).toEqual(['Bob Smith', 'Carol Jones']);
  });

  it('filters by company prefix, ignoring case', async () => {
    const res = await api.get('/api/contacts').query({ company: 'acme' });

    expect(names(res.body.items)).toEqual(['Alice Johnson', 'Carol Jones']);
  });

  it('combines search, tag filter and company filter', async () => {
    const lead = await insertTag('Lead');
    await tagContact(alice, lead);
    await tagContact(bob, lead);

    const res = await api.get('/api/contacts').query({ q: 'o', tagId: lead, company: 'acme' });

    expect(names(res.body.items)).toEqual(['Alice Johnson']);
  });

  it.each([
    ['name', 'asc', ['Alice Johnson', 'Bob Smith', 'Carol Jones']],
    ['name', 'desc', ['Carol Jones', 'Bob Smith', 'Alice Johnson']],
    ['createdAt', 'asc', ['Alice Johnson', 'Carol Jones', 'Bob Smith']],
    ['createdAt', 'desc', ['Bob Smith', 'Carol Jones', 'Alice Johnson']],
  ])('sorts by %s %s', async (sort, order, expected) => {
    const res = await api.get('/api/contacts').query({ sort, order });

    expect(names(res.body.items)).toEqual(expected);
  });

  it.each([
    ['limit below 1', { limit: 0 }],
    ['limit above 100', { limit: 101 }],
    ['an unknown sort field', { sort: 'email' }],
    ['an unknown order', { order: 'sideways' }],
    ['a tag id that is not a number', { tagId: 'abc' }],
    ['a cursor that is not ours', { cursor: 'not-a-cursor' }],
  ])('rejects %s with 400', async (_label, query) => {
    const res = await api.get('/api/contacts').query(query);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toMatch(/VALIDATION_ERROR|INVALID_CURSOR/);
  });
});

describe('GET /api/contacts pagination', () => {
  // Seven contacts. Same name and same timestamp on purpose: only the id can break the tie.
  beforeEach(async () => {
    for (let i = 0; i < 7; i++) {
      await insertContact({
        firstName: 'Same',
        lastName: 'Name',
        createdAt: '2024-01-01T00:00:00Z',
      });
    }
  });

  it.each([
    ['name', 'asc'],
    ['name', 'desc'],
    ['createdAt', 'asc'],
    ['createdAt', 'desc'],
  ])('walks forward and back through %s %s without skipping or repeating', async (sort, order) => {
    const page = (cursor?: string) =>
      api.get('/api/contacts').query({ sort, order, limit: 3, ...(cursor && { cursor }) });
    const ids = (res: { body: { items: Item[] } }) => res.body.items.map((item) => item.id);

    const first = await page();
    expect(first.body.items).toHaveLength(3);
    expect(first.body.pageInfo.prevCursor).toBeNull();

    const second = await page(first.body.pageInfo.nextCursor);
    expect(second.body.items).toHaveLength(3);

    const third = await page(second.body.pageInfo.nextCursor);
    expect(third.body.items).toHaveLength(1);
    expect(third.body.pageInfo.nextCursor).toBeNull();

    const seen = [...ids(first), ...ids(second), ...ids(third)];
    const expectedOrder = ['1', '2', '3', '4', '5', '6', '7'];
    expect(seen).toEqual(order === 'asc' ? expectedOrder : expectedOrder.reverse());

    // Going back shows exactly the pages we came through.
    const backToSecond = await page(third.body.pageInfo.prevCursor);
    expect(ids(backToSecond)).toEqual(ids(second));
    expect(backToSecond.body.pageInfo.nextCursor).not.toBeNull();

    const backToFirst = await page(backToSecond.body.pageInfo.prevCursor);
    expect(ids(backToFirst)).toEqual(ids(first));
    expect(backToFirst.body.pageInfo.prevCursor).toBeNull();
  });

  it('rejects a cursor that was made for a different sort', async () => {
    const byName = await api.get('/api/contacts').query({ sort: 'name', limit: 3 });

    const res = await api
      .get('/api/contacts')
      .query({ sort: 'createdAt', limit: 3, cursor: byName.body.pageInfo.nextCursor });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_CURSOR');
  });
});

describe('GET /api/contacts/:id', () => {
  it('returns one contact with its tags', async () => {
    const id = await insertContact({ firstName: 'Dana', lastName: 'Lee', email: 'dana@x.io' });
    const vip = await insertTag('VIP');
    await tagContact(id, vip);

    const res = await api.get(`/api/contacts/${id}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id,
      firstName: 'Dana',
      lastName: 'Lee',
      email: 'dana@x.io',
      phone: null,
      company: null,
      version: 1,
      tags: [{ id: vip, name: 'VIP' }],
    });
    expect(res.body.createdAt).toEqual(expect.any(String));
    expect(res.body.updatedAt).toEqual(expect.any(String));
  });

  it('returns 404 for an id that does not exist', async () => {
    const res = await api.get('/api/contacts/999');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 400 for an id that is not a number', async () => {
    const res = await api.get('/api/contacts/abc');

    expect(res.status).toBe(400);
  });
});

describe('PATCH /api/contacts/:id', () => {
  let id: string;

  beforeEach(async () => {
    id = await insertContact({
      firstName: 'Dana',
      lastName: 'Lee',
      email: 'dana@x.io',
      company: 'Initech',
    });
  });

  it('updates the contact, bumps the version and records what changed', async () => {
    const before = await api.get(`/api/contacts/${id}`);

    const res = await api
      .patch(`/api/contacts/${id}`)
      .send({ version: 1, firstName: 'Dayna', company: 'Hooli' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id,
      firstName: 'Dayna',
      lastName: 'Lee',
      company: 'Hooli',
      version: 2,
    });
    expect(Date.parse(res.body.updatedAt)).toBeGreaterThan(Date.parse(before.body.updatedAt));

    const activity = await api.get(`/api/contacts/${id}/activity`);
    expect(activity.body.items).toHaveLength(1);
    expect(activity.body.items[0]).toMatchObject({
      contactId: id,
      type: 'CONTACT_UPDATED',
      details: {
        changes: {
          firstName: { from: 'Dana', to: 'Dayna' },
          company: { from: 'Initech', to: 'Hooli' },
        },
      },
    });
    expect(activity.body.items[0].createdAt).toEqual(expect.any(String));
  });

  it('trims text and stores the email in lowercase', async () => {
    const res = await api
      .patch(`/api/contacts/${id}`)
      .send({ version: 1, lastName: '  Li  ', email: '  Dana.Li@X.IO ' });

    expect(res.body).toMatchObject({ lastName: 'Li', email: 'dana.li@x.io' });
  });

  it('clears optional fields when they are sent empty', async () => {
    const res = await api
      .patch(`/api/contacts/${id}`)
      .send({ version: 1, email: '', company: null });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ email: null, company: null });
  });

  it('does nothing when no value actually changes', async () => {
    const res = await api.patch(`/api/contacts/${id}`).send({ version: 1, firstName: 'Dana' });

    expect(res.status).toBe(200);
    expect(res.body.version).toBe(1);
    expect(await activityTypes(id)).toEqual([]);
  });

  describe('concurrent updates', () => {
    it('rejects an update made from a stale version and returns the current contact', async () => {
      // User B saves first.
      await api.patch(`/api/contacts/${id}`).send({ version: 1, company: 'From B' });

      // User A still has version 1 on screen.
      const res = await api.patch(`/api/contacts/${id}`).send({ version: 1, company: 'From A' });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('VERSION_CONFLICT');
      expect(res.body.error.details.current).toMatchObject({ company: 'From B', version: 2 });

      // B's change is still there, and only B's change was logged.
      const now = await api.get(`/api/contacts/${id}`);
      expect(now.body.company).toBe('From B');
      expect(await activityTypes(id)).toEqual(['CONTACT_UPDATED']);
    });

    it('lets exactly one of two simultaneous updates win', async () => {
      const [a, b] = await Promise.all([
        api.patch(`/api/contacts/${id}`).send({ version: 1, company: 'From A' }),
        api.patch(`/api/contacts/${id}`).send({ version: 1, company: 'From B' }),
      ]);

      expect([a.status, b.status].sort()).toEqual([200, 409]);
      const now = await api.get(`/api/contacts/${id}`);
      expect(now.body.version).toBe(2);
    });
  });

  describe('unique email', () => {
    it('rejects an email another contact already has, ignoring case', async () => {
      await insertContact({ email: 'taken@x.io' });

      const res = await api.patch(`/api/contacts/${id}`).send({ version: 1, email: 'TAKEN@x.io' });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EMAIL_TAKEN');
      const now = await api.get(`/api/contacts/${id}`);
      expect(now.body).toMatchObject({ email: 'dana@x.io', version: 1 });
    });

    it('allows many contacts to have no email', async () => {
      const other = await insertContact({ email: 'other@x.io' });

      const first = await api.patch(`/api/contacts/${id}`).send({ version: 1, email: '' });
      const second = await api.patch(`/api/contacts/${other}`).send({ version: 1, email: '' });

      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
    });
  });

  it.each([
    ['an invalid email', { version: 1, email: 'not-an-email' }, 'email'],
    ['an empty first name', { version: 1, firstName: '   ' }, 'firstName'],
    ['a last name over 100 characters', { version: 1, lastName: 'x'.repeat(101) }, 'lastName'],
    ['a phone with letters', { version: 1, phone: 'call me' }, 'phone'],
    ['a phone with too few digits', { version: 1, phone: '12345' }, 'phone'],
    ['a missing version', { firstName: 'Dana' }, 'version'],
    ['a version that is not a whole number', { version: 1.5, firstName: 'D' }, 'version'],
  ])('rejects %s with 400 and names the field', async (_label, body, field) => {
    const res = await api.patch(`/api/contacts/${id}`).send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.fields).toHaveProperty(field);
  });

  it('rejects fields that cannot be edited', async () => {
    const res = await api.patch(`/api/contacts/${id}`).send({ version: 1, id: '5', createdAt: 0 });

    expect(res.status).toBe(400);
  });

  it('rejects a body that is not valid JSON', async () => {
    const res = await api
      .patch(`/api/contacts/${id}`)
      .set('Content-Type', 'application/json')
      .send('{ nope');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('returns 404 for a contact that does not exist', async () => {
    const res = await api.patch('/api/contacts/999').send({ version: 1, firstName: 'X' });

    expect(res.status).toBe(404);
  });
});
