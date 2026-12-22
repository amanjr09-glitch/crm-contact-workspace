import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeContact, mockApi, renderApp } from '../../test/renderApp';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const isContact = (url: string) => url.endsWith('/api/contacts/7');

describe('contact detail', () => {
  it('shows the contact, its tags and its activity', async () => {
    mockApi(({ url }) => {
      if (isContact(url)) return [200, makeContact()];
      if (url.includes('/activity')) {
        return [
          200,
          {
            items: [
              {
                id: '1',
                contactId: '7',
                type: 'TAG_ADDED',
                details: { tagName: 'Lead' },
                createdAt: '2026-01-02T00:00:00.000Z',
              },
            ],
          },
        ];
      }
    });
    renderApp('/contacts/7');

    expect(await screen.findByRole('heading', { name: 'Priya Patel' })).toBeTruthy();
    expect(screen.getByText('priya@acme.test')).toBeTruthy();
    // Shown twice: as the highlighted latest change, and in the feed below it.
    expect(await screen.findAllByText('Tag "Lead" added')).toHaveLength(2);
  });

  it('shows an illustrated empty state when the contact has no activity', async () => {
    mockApi(({ url }) => {
      if (isContact(url)) return [200, makeContact()];
      if (url.includes('/activity')) return [200, { items: [] }];
    });
    renderApp('/contacts/7');

    expect(await screen.findByText('No activity yet')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Nothing found' })).toBeTruthy();
    expect(screen.getByText('Edits and tag changes to this contact will appear here.')).toBeTruthy();
  });

  it('says so when the contact does not exist', async () => {
    mockApi(({ url }) => {
      if (isContact(url)) return [404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }];
    });
    renderApp('/contacts/7');

    expect(await screen.findByText('This contact does not exist.')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Not found' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to contacts' })).toBeTruthy();
  });

  it('blocks invalid input before calling the server', async () => {
    const calls = mockApi(({ url }) => (isContact(url) ? [200, makeContact()] : undefined));
    renderApp('/contacts/7');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Edit contact' }));
    await user.clear(screen.getByLabelText('First name'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByText('First name is required')).toBeTruthy();
    expect(calls.some((call) => call.method === 'PATCH')).toBe(false);
  });

  it('warns before throwing away unsaved edits', async () => {
    mockApi(({ url }) => (isContact(url) ? [200, makeContact()] : undefined));
    renderApp('/contacts/7');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Edit contact' }));
    await user.type(screen.getByLabelText('Company'), ' Ltd');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('dialog', { name: 'Discard unsaved changes?' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Discard changes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows a server field error next to the field', async () => {
    mockApi(({ url, method }) => {
      if (method === 'PATCH') {
        return [
          409,
          {
            error: {
              code: 'EMAIL_TAKEN',
              message: 'Another contact already uses this email.',
              details: { fields: { email: 'Another contact already uses this email' } },
            },
          },
        ];
      }
      if (isContact(url)) return [200, makeContact()];
    });
    renderApp('/contacts/7');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Edit contact' }));
    await user.clear(screen.getByLabelText('Email'));
    await user.type(screen.getByLabelText('Email'), 'taken@acme.test');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Another contact already uses this email')).toBeTruthy();
  });

  it('on a conflicting update, shows both versions and lets the user save again', async () => {
    const theirs = makeContact({ company: 'Initech', version: 2 });
    const calls = mockApi(({ url, method, body }) => {
      if (method === 'PATCH') {
        const { version } = body as { version: number };
        if (version === 1) {
          return [
            409,
            {
              error: {
                code: 'VERSION_CONFLICT',
                message: 'This contact was changed by someone else after you opened it.',
                details: { current: theirs },
              },
            },
          ];
        }
        return [200, makeContact({ company: 'Globex', version: 3 })];
      }
      if (isContact(url)) return [200, makeContact()];
    });
    renderApp('/contacts/7');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Edit contact' }));
    await user.clear(screen.getByLabelText('Company'));
    await user.type(screen.getByLabelText('Company'), 'Globex');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Both versions are visible, and the user's edit is still in the form.
    expect(await screen.findByText(/changed by someone else/)).toBeTruthy();
    const conflictBox = within(screen.getByRole('alert'));
    expect(conflictBox.getByText('Globex')).toBeTruthy();
    expect(conflictBox.getByText('Initech')).toBeTruthy();
    expect((screen.getByLabelText('Company') as HTMLInputElement).value).toBe('Globex');

    await user.click(screen.getByRole('button', { name: 'Save my changes' }));

    await waitFor(() => expect(screen.queryByText(/changed by someone else/)).toBeNull());
    const patches = calls.filter((call) => call.method === 'PATCH');
    expect(patches[1]?.body).toEqual({ version: 2, company: 'Globex' });
  });

  it('shows how complete the profile is, from the details the contact has', async () => {
    mockApi(({ url }) => (isContact(url) ? [200, makeContact({ phone: null })] : undefined));
    renderApp('/contacts/7');

    expect(await screen.findByText('75%')).toBeTruthy();
    expect(screen.getByText('Add a phone number')).toBeTruthy();
  });

  it('opens the edit dialog and closes it again on Cancel', async () => {
    mockApi(({ url }) => (isContact(url) ? [200, makeContact()] : undefined));
    renderApp('/contacts/7');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Edit contact' }));
    expect(screen.getByRole('dialog', { name: 'Edit contact' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('narrows the activity feed with the tabs', async () => {
    const event = (id: string, type: string, details: object) => ({
      id,
      contactId: '7',
      type,
      details,
      createdAt: '2026-01-02T00:00:00.000Z',
    });
    mockApi(({ url }) => {
      if (isContact(url)) return [200, makeContact()];
      if (url.includes('/activity')) {
        return [
          200,
          {
            items: [
              event('2', 'TAG_ADDED', { tagName: 'VIP' }),
              event('1', 'CONTACT_UPDATED', { changes: { company: { from: 'A', to: 'B' } } }),
            ],
          },
        ];
      }
    });
    renderApp('/contacts/7');
    const user = userEvent.setup();

    await screen.findByText('Company changed from "A" to "B"');
    await user.click(screen.getByRole('tab', { name: 'Tag changes' }));

    await waitFor(() => expect(screen.queryByText('Company changed from "A" to "B"')).toBeNull());
    expect(screen.getAllByText('Tag "VIP" added').length).toBeGreaterThan(0);
  });

  it('cuts a long email with "…" and shows all of it on hover', async () => {
    // jsdom does no layout, so pretend every element is narrower than its text.
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
    const email = 'a.very.long.address.that.does.not.fit@example-company.test';
    mockApi(({ url }) => (isContact(url) ? [200, makeContact({ email })] : undefined));
    renderApp('/contacts/7');
    const user = userEvent.setup();

    await user.hover(await screen.findByText(email));

    expect((await screen.findByRole('tooltip')).textContent).toContain(email);
    vi.restoreAllMocks();
  });

  it('shows three tags beside the name and folds the rest into "+N"', async () => {
    const tags = ['Customer', 'Lead', 'Partner', 'Prospect', 'VIP'].map((name, index) => ({
      id: String(index + 1),
      name,
    }));
    mockApi(({ url }) => (isContact(url) ? [200, makeContact({ tags })] : undefined));
    renderApp('/contacts/7');

    const header = within(
      (await screen.findByRole('heading', { name: 'Priya Patel' })).closest('header')!,
    );

    expect(header.getByRole('button', { name: '2 more tags: Prospect, VIP' }).textContent).toBe(
      '+2',
    );
    expect(header.queryByText('VIP')).toBeNull();
  });

  it('adds and removes a tag', async () => {
    const calls = mockApi(({ url, method }) => {
      if (method === 'POST') {
        return [200, makeContact({ tags: [{ id: '2', name: 'VIP' }] })];
      }
      if (method === 'DELETE') return [200, makeContact({ tags: [] })];
      if (isContact(url)) return [200, makeContact()];
    });
    renderApp('/contacts/7');
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Add a tag'), 'VIP');
    await user.click(screen.getByRole('button', { name: 'Add tag' }));
    await user.click(await screen.findByRole('button', { name: 'Remove tag VIP' }));

    await waitFor(() => expect(calls.some((call) => call.method === 'DELETE')).toBe(true));
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({ name: 'VIP' });
    expect(calls.find((call) => call.method === 'DELETE')?.url).toContain('/api/contacts/7/tags/2');
  });
});
