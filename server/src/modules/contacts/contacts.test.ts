import { beforeEach, describe, expect, it } from 'vitest';
import { pool } from '../../db/pool.js';
import { subscribe, type ChangeEvent } from '../../shared/events.js';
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

  it('lists the newest contacts first when no sort is asked for', async () => {
    const res = await api.get('/api/contacts');

    // Created in March, February, January.
    expect(names(res.body.items)).toEqual(['Bob Smith', 'Carol Jones', 'Alice Johnson']);
  });

  it('pages through the default order with cursors', async () => {
    const first = await api.get('/api/contacts').query({ limit: 2 });
    const second = await api
      .get('/api/contacts')
      .query({ limit: 2, cursor: first.body.pageInfo.nextCursor });

    expect(names(first.body.items)).toEqual(['Bob Smith', 'Carol Jones']);
    expect(names(second.body.items)).toEqual(['Alice Johnson']);
  });

  it('returns contacts with their tags', async () => {
    const vip = await insertTag('VIP');
    await tagContact(alice, vip);

    const res = await api.get('/api/contacts').query({ sort: 'name' });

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
    expect(res.body.total).toEqual({ count: 3 });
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
    const res = await api.get('/api/contacts').query({ company: 'acme', sort: 'name' });

    expect(names(res.body.items)).toEqual(['Alice Johnson', 'Carol Jones']);
  });

  it('filters by the date a contact was created, both days included', async () => {
    const range = await api
      .get('/api/contacts')
      .query({ createdFrom: '2024-02-01', createdTo: '2024-03-01' });
    const fromOnly = await api.get('/api/contacts').query({ createdFrom: '2024-02-02' });
    const toOnly = await api.get('/api/contacts').query({ createdTo: '2024-01-01' });

    expect(names(range.body.items)).toEqual(['Bob Smith', 'Carol Jones']);
    expect(names(fromOnly.body.items)).toEqual(['Bob Smith']);
    expect(names(toOnly.body.items)).toEqual(['Alice Johnson']);
  });

  it("cuts days in the viewer's time zone when one is sent", async () => {
    // 20:00 UTC on 31 May is already 1 June in India.
    await insertContact({ firstName: 'Late', lastName: 'Evening', createdAt: '2024-05-31T20:00:00Z' });
    const june = { createdFrom: '2024-06-01', createdTo: '2024-06-01' };

    const utc = await api.get('/api/contacts').query(june);
    const india = await api.get('/api/contacts').query({ ...june, timeZone: 'Asia/Calcutta' });
    const bad = await api.get('/api/contacts').query({ ...june, timeZone: 'Mars/Olympus' });

    expect(names(utc.body.items)).toEqual([]);
    expect(names(india.body.items)).toEqual(['Late Evening']);
    expect(bad.status).toBe(400);
  });

  it('finds contacts that have no email or no phone', async () => {
    await insertContact({ firstName: 'Dan', lastName: 'Brown', email: 'dan@acme.com' });

    const noEmail = await api.get('/api/contacts').query({ noEmail: 'true', sort: 'name' });
    const noPhone = await api.get('/api/contacts').query({ noPhone: 'true', sort: 'name' });

    expect(names(noEmail.body.items)).toEqual(['Carol Jones']);
    expect(names(noPhone.body.items)).toEqual(['Carol Jones', 'Dan Brown']);
  });

  it('rejects a date that is not a real date', async () => {
    const res = await api.get('/api/contacts').query({ createdFrom: '2024-13-45' });

    expect(res.status).toBe(400);
    expect(res.body.error.details.fields.createdFrom).toBeDefined();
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
    ['company', 'asc', ['Alice Johnson', 'Carol Jones', 'Bob Smith']],
    ['company', 'desc', ['Bob Smith', 'Carol Jones', 'Alice Johnson']],
  ])('sorts by %s %s', async (sort, order, expected) => {
    const res = await api.get('/api/contacts').query({ sort, order });

    expect(names(res.body.items)).toEqual(expected);
  });

  it('puts contacts without a company first when sorting by company A to Z', async () => {
    await insertContact({ firstName: 'Dan', lastName: 'Brown', company: null });

    const res = await api.get('/api/contacts').query({ sort: 'company' });

    expect(names(res.body.items)[0]).toBe('Dan Brown');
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
    // No contact here has a company: paging must still work when the sort value is empty.
    ['company', 'asc'],
    ['company', 'desc'],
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

describe('POST /api/contacts', () => {
  it('creates a contact and returns it with version 1 and no tags', async () => {
    const res = await api.post('/api/contacts').send({
      firstName: ' Dana ',
      lastName: 'Lee',
      email: 'Dana@X.io',
      phone: '+1 (415) 555-0101',
      company: 'Initech',
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      firstName: 'Dana',
      lastName: 'Lee',
      email: 'dana@x.io',
      phone: '+1 (415) 555-0101',
      company: 'Initech',
      version: 1,
      tags: [],
    });
    // It is really stored: reading it back gives the same contact.
    expect((await api.get(`/api/contacts/${res.body.id}`)).body).toEqual(res.body);
  });

  it('needs only a first and last name; blank optional fields are stored as empty', async () => {
    const res = await api
      .post('/api/contacts')
      .send({ firstName: 'Dana', lastName: 'Lee', email: '  ', phone: '' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ email: null, phone: null, company: null });
  });

  it('can be found by search straight away', async () => {
    await api.post('/api/contacts').send({ firstName: 'Zebedee', lastName: 'Quill' });

    const res = await api.get('/api/contacts').query({ q: 'zebedee' });

    expect(names(res.body.items)).toEqual(['Zebedee Quill']);
  });

  it('rejects an email another contact already has, whatever its capitals', async () => {
    await insertContact({ email: 'taken@x.io' });

    const res = await api
      .post('/api/contacts')
      .send({ firstName: 'Dana', lastName: 'Lee', email: 'TAKEN@x.io' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
    expect(res.body.error.details.fields.email).toBeDefined();
  });

  it.each([
    ['a missing first name', { lastName: 'Lee' }, 'firstName'],
    ['a blank last name', { firstName: 'Dana', lastName: '   ' }, 'lastName'],
    ['a malformed email', { firstName: 'Dana', lastName: 'Lee', email: 'nope' }, 'email'],
    ['a phone with too few digits', { firstName: 'Dana', lastName: 'Lee', phone: '12' }, 'phone'],
    ['a field that does not exist', { firstName: 'Dana', lastName: 'Lee', role: 'x' }, '_'],
  ])('rejects %s', async (_label, body, field) => {
    const res = await api.post('/api/contacts').send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.fields[field]).toBeDefined();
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

describe('GET /api/companies', () => {
  it('lists each company once, in order, ignoring capitals and contacts without one', async () => {
    await insertContact({ company: 'Globex' });
    await insertContact({ company: 'Acme Corp' });
    await insertContact({ company: 'acme corp' });
    await insertContact({ company: 'Initech' });
    await insertContact({ company: null });

    const res = await api.get('/api/companies');

    expect(res.status).toBe(200);
    expect(res.body.items.map((name: string) => name.toLowerCase())).toEqual([
      'acme corp',
      'globex',
      'initech',
    ]);
  });

  it('returns an empty list when no contact has a company', async () => {
    await insertContact({ company: null });

    expect((await api.get('/api/companies')).body.items).toEqual([]);
  });
});

describe('GET /api/contacts/export', () => {
  beforeEach(async () => {
    const vip = await insertTag('VIP');
    const lead = await insertTag('Lead');
    const ann = await insertContact({
      firstName: 'Ann',
      lastName: 'Lee',
      email: 'ann@acme.com',
      phone: '+1 415 555 0101',
      company: 'Acme, Inc.',
      createdAt: '2024-01-02T10:00:00Z',
    });
    await tagContact(ann, vip);
    await tagContact(ann, lead);
    await insertContact({
      firstName: 'Ben',
      lastName: 'Say "hi"',
      company: '=SUM(A1)',
      createdAt: '2024-02-03T10:00:00Z',
    });
  });

  it('returns the matching contacts as a CSV file, sorted by name', async () => {
    const res = await api.get('/api/contacts/export');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.text.split('\r\n')).toEqual([
      'First name,Last name,Email,Phone,Company,Tags,Created',
      // A comma inside a value is quoted; two tags are joined with "; ".
      'Ann,Lee,ann@acme.com,+1 415 555 0101,"Acme, Inc.",Lead; VIP,2024-01-02',
      // A quote inside a value is doubled. A value a spreadsheet would run as a formula
      // gets a leading apostrophe, so it is shown as text.
      `Ben,"Say ""hi""",,,'=SUM(A1),,2024-02-03`,
      '',
    ]);
  });

  it('applies the same filters as the list', async () => {
    const res = await api.get('/api/contacts/export').query({ q: 'ben' });

    expect(res.text.split('\r\n')).toHaveLength(3);
    expect(res.text).toContain('Ben');
    expect(res.text).not.toContain('Ann');
  });

  it('exports every match, however many batches that takes', async () => {
    // The test configuration sets the batch size to 5. Twelve contacts exist here.
    for (let i = 0; i < 10; i++) await insertContact({ firstName: `Person${i}` });

    const res = await api.get('/api/contacts/export');
    const lines = res.text.trimEnd().split('\r\n');

    expect(res.status).toBe(200);
    expect(lines).toHaveLength(13); // the header and twelve contacts
    expect(new Set(lines).size).toBe(13); // none repeated
  });
});

describe('profile pictures', () => {
  it('returns the picture address when a contact has one, and null when not', async () => {
    const withPicture = await insertContact({ firstName: 'Ann' });
    const without = await insertContact({ firstName: 'Ben' });
    await pool.query('UPDATE contacts SET avatar_url = $1 WHERE id = $2', [
      'https://example.test/ann.svg',
      withPicture,
    ]);

    expect((await api.get(`/api/contacts/${withPicture}`)).body.avatarUrl).toBe(
      'https://example.test/ann.svg',
    );
    expect((await api.get(`/api/contacts/${without}`)).body.avatarUrl).toBeNull();
  });
});

describe('POST /api/contacts/import', () => {
  const importRows = (contacts: unknown[]) => api.post('/api/contacts/import').send({ contacts });

  it('creates every valid row, with its tags', async () => {
    const res = await importRows([
      {
        firstName: 'Ann',
        lastName: 'Lee',
        email: 'Ann@X.io',
        company: 'Acme',
        tags: ['VIP', 'Lead'],
      },
      { firstName: 'Ben', lastName: 'Ray', phone: '+1 415 555 0101', tags: ['vip'] },
    ]);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ created: 2, duplicates: [], invalid: [] });

    const list = await api.get('/api/contacts').query({ sort: 'name' });
    expect(names(list.body.items)).toEqual(['Ann Lee', 'Ben Ray']);
    expect(list.body.items[0]).toMatchObject({ email: 'ann@x.io', company: 'Acme' });
    expect(list.body.items[0].tags.map((tag: { name: string }) => tag.name)).toEqual([
      'Lead',
      'VIP',
    ]);
    // "vip" is the same tag as "VIP", and its count covers both contacts.
    const tags = (await api.get('/api/tags')).body.items;
    expect(tags).toEqual([
      { id: expect.any(String), name: 'Lead', contactCount: 1 },
      { id: expect.any(String), name: 'VIP', contactCount: 2 },
    ]);
  });

  it('skips a row whose email is already used, in the database or earlier in the file', async () => {
    await insertContact({ email: 'taken@x.io' });

    const res = await importRows([
      { firstName: 'Ann', lastName: 'Lee', email: 'TAKEN@x.io' },
      { firstName: 'Ben', lastName: 'Ray', email: 'new@x.io' },
      { firstName: 'Cy', lastName: 'Fox', email: 'new@x.io' },
    ]);

    // Positions count from 0, in the order the rows were sent.
    expect(res.body).toEqual({ created: 1, duplicates: [0, 2], invalid: [] });
  });

  it('imports the good rows and reports the bad ones, saying what is wrong with each', async () => {
    const res = await importRows([
      { firstName: 'Ann', lastName: 'Lee' },
      { firstName: '', lastName: 'Ray', email: 'nope' },
      { firstName: 'Cy', lastName: 'Fox', phone: '12' },
    ]);

    expect(res.body.created).toBe(1);
    expect(res.body.invalid).toEqual([
      {
        index: 1,
        fields: { firstName: 'First name is required', email: 'Enter a valid email address' },
      },
      { index: 2, fields: { phone: 'Phone must have 7 to 15 digits' } },
    ]);
  });

  it('announces the import as one bulk change', async () => {
    const events: ChangeEvent[] = [];
    const unsubscribe = subscribe((event) => events.push(event));

    await importRows([{ firstName: 'Ann', lastName: 'Lee' }]);
    unsubscribe();

    expect(events).toEqual([{ type: 'bulk' }]);
  });

  it.each([
    ['no rows', { contacts: [] }],
    ['more than 500 rows', { contacts: Array.from({ length: 501 }, () => ({})) }],
    ['a body without rows', {}],
  ])('rejects %s', async (_label, body) => {
    const res = await api.post('/api/contacts/import').send(body);

    expect(res.status).toBe(400);
  });
});
