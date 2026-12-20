import { afterEach, describe, expect, it } from 'vitest';
import { api, insertContact } from '../test/helpers.js';
import { subscribe, type ChangeEvent } from './events.js';

describe('change events', () => {
  let unsubscribe = () => {};
  afterEach(() => unsubscribe());

  /** Collects every event published while the test runs. */
  function listen() {
    const events: ChangeEvent[] = [];
    unsubscribe = subscribe((event) => events.push(event));
    return events;
  }

  it('announces an updated contact, but only once it has really been saved', async () => {
    const id = await insertContact({ company: 'Acme' });
    const events = listen();

    await api.patch(`/api/contacts/${id}`).send({ version: 1, company: 'Globex' });
    // A stale save changes nothing, so it announces nothing.
    await api.patch(`/api/contacts/${id}`).send({ version: 1, company: 'Initech' });

    expect(events).toEqual([{ type: 'contact', id }]);
  });

  it('announces a new contact and tag changes', async () => {
    const events = listen();

    const created = await api.post('/api/contacts').send({ firstName: 'Dana', lastName: 'Lee' });
    const id = created.body.id as string;
    const tagged = await api.post(`/api/contacts/${id}/tags`).send({ name: 'VIP' });
    await api.delete(`/api/contacts/${id}/tags/${tagged.body.tags[0].id}`);

    expect(events).toEqual([
      { type: 'contact', id },
      { type: 'contact', id },
      { type: 'contact', id },
    ]);
  });

  it('announces a bulk change as one event, not one per contact', async () => {
    const first = await insertContact();
    const second = await insertContact();
    const events = listen();

    await api.post('/api/contacts/bulk/tags').send({ contactIds: [first, second], name: 'VIP' });

    expect(events).toEqual([{ type: 'bulk' }]);
  });

  it('stops delivering after unsubscribing', async () => {
    const id = await insertContact();
    const events = listen();
    unsubscribe();

    await api.patch(`/api/contacts/${id}`).send({ version: 1, company: 'Globex' });

    expect(events).toEqual([]);
  });
});
