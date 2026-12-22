import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeContact, mockApi, renderApp } from '../../test/renderApp';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const page = (items: unknown[], extra: object = {}) => ({
  items,
  pageInfo: { nextCursor: null, prevCursor: null },
  total: { count: items.length },
  ...extra,
});

const isList = (url: string) => url.includes('/api/contacts?');

const twoContacts = [
  makeContact(),
  makeContact({ id: '8', firstName: 'Aarav', lastName: 'Ahmed', email: null }),
];

describe('contacts list', () => {
  it('shows the contacts and how many matched', async () => {
    mockApi(({ url }) => (isList(url) ? [200, page(twoContacts)] : undefined));
    renderApp('/');

    expect(await screen.findByRole('link', { name: 'Priya Patel' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Aarav Ahmed' })).toBeTruthy();
    expect(screen.getByText('2 contacts')).toBeTruthy();
  });

  it('shows the exact total, however large', async () => {
    mockApi(({ url }) =>
      isList(url) ? [200, page(twoContacts, { total: { count: 48213 } })] : undefined,
    );
    renderApp('/');

    expect(await screen.findByText('48,213 contacts')).toBeTruthy();
  });

  it('shows a spinner, not placeholder rows, while the first page loads', async () => {
    mockApi(({ url }) => (isList(url) ? [200, page(twoContacts)] : undefined));
    renderApp('/');

    const loading = screen.getByRole('status', { name: 'Loading contacts' });
    expect(loading.querySelector('.animate-spin')).toBeTruthy();
    expect(document.querySelector('[data-slot="skeleton"]')).toBeNull();
    expect(await screen.findByRole('link', { name: 'Priya Patel' })).toBeTruthy();
  });

  it('says when nothing matches and offers to clear the filters', async () => {
    const calls = mockApi(({ url }) => (isList(url) ? [200, page([])] : undefined));
    renderApp('/?q=zzzz');
    const user = userEvent.setup();

    expect(await screen.findByText('No contacts match these filters.')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Nothing found' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    await waitFor(() => expect(calls.at(-1)?.url).not.toContain('q=zzzz'));
  });

  it('shows a failed request with a way to retry', async () => {
    let fail = true;
    mockApi(({ url }) => {
      if (!isList(url)) return undefined;
      return fail
        ? [500, { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } }]
        : [200, page(twoContacts)];
    });
    renderApp('/');
    const user = userEvent.setup();

    expect(await screen.findByText('Something went wrong.')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Something broke' })).toBeTruthy();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('link', { name: 'Priya Patel' })).toBeTruthy();
  });

  it('sends the search text to the backend', async () => {
    const calls = mockApi(({ url }) => (isList(url) ? [200, page(twoContacts)] : undefined));
    renderApp('/');
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Search'), 'priya');

    await waitFor(() => expect(calls.at(-1)?.url).toContain('q=priya'));
  });

  it('filters in two steps: pick what to filter by, then pick the value', async () => {
    const calls = mockApi(({ url }) => {
      if (url.includes('/api/companies')) return [200, { items: ['Acme Corp', 'Globex'] }];
      if (url.includes('/api/tags')) {
        return [200, { items: [{ id: '4', name: 'VIP', contactCount: 12 }] }];
      }
      return isList(url) ? [200, page(twoContacts)] : undefined;
    });
    renderApp('/');
    const user = userEvent.setup();
    const lastUrl = () => calls.filter((call) => isList(call.url)).at(-1)?.url;

    // Step one lists the things you can filter by.
    await user.click(await screen.findByRole('button', { name: /Filters/ }));
    const panel = within(await screen.findByRole('dialog'));
    await user.click(panel.getByRole('button', { name: /Company/ }));

    // Step two shows only that filter. Picking a value applies it and returns to step one.
    await user.click(await panel.findByRole('option', { name: 'Globex' }));
    await waitFor(() => expect(lastUrl()).toContain('company=Globex'));
    expect(await panel.findByRole('button', { name: /Company.*Globex/ })).toBeTruthy();

    await user.click(panel.getByRole('button', { name: /^Tag/ }));
    await user.click(await panel.findByRole('option', { name: /VIP/ }));
    await waitFor(() => expect(lastUrl()).toContain('tagId=4'));

    await user.click(await panel.findByRole('button', { name: /Missing details/ }));
    await user.click(panel.getByLabelText('No email'));
    await waitFor(() => expect(lastUrl()).toContain('noEmail=true'));

    // "Back" returns to the list of filters without changing anything.
    await user.click(panel.getByRole('button', { name: 'Back to all filters' }));
    await user.click(await panel.findByRole('button', { name: /Created/ }));
    await user.type(panel.getByLabelText('Created from'), '2026-01-15');
    await waitFor(() => expect(lastUrl()).toContain('createdFrom=2026-01-15'));

    // Each active filter is also listed above the table, and can be removed on its own.
    await user.click(screen.getByRole('button', { name: 'Remove filter No email' }));
    await waitFor(() => expect(lastUrl()).not.toContain('noEmail'));
    expect(lastUrl()).toContain('company=Globex');
  });

  it('keeps a half-typed date in the box and only filters once the year is complete', async () => {
    const calls = mockApi(({ url }) => (isList(url) ? [200, page(twoContacts)] : undefined));
    renderApp('/');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Filters/ }));
    const panel = within(await screen.findByRole('dialog'));
    await user.click(panel.getByRole('button', { name: /Created/ }));
    const from = panel.getByLabelText<HTMLInputElement>('Created from');

    // A browser reports "0002" after the first digit of the year is typed.
    fireEvent.change(from, { target: { value: '0002-06-01' } });
    expect(from.value).toBe('0002-06-01');
    fireEvent.change(from, { target: { value: '2026-06-01' } });

    await waitFor(() => expect(calls.at(-1)?.url).toContain('createdFrom=2026-06-01'));
    // The table shows local dates, so the filter must cut days in the same time zone.
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(calls.at(-1)?.url).toContain(`timeZone=${encodeURIComponent(zone)}`);
    expect(calls.some((call) => call.url.includes('createdFrom=0002'))).toBe(false);

    // Clearing from outside the box empties it too.
    await user.click(panel.getByRole('button', { name: 'Clear dates' }));
    expect(from.value).toBe('');
  });

  it('warns before throwing away a half-filled new contact', async () => {
    mockApi(({ url }) => (isList(url) ? [200, page(twoContacts)] : undefined));
    renderApp('/');
    const user = userEvent.setup();
    const reload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };

    // An untouched form closes straight away, and a reload is not interrupted.
    await user.click(await screen.findByRole('button', { name: 'Add contact' }));
    expect(reload()).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Add contact' }));
    await user.type(screen.getByLabelText('First name'), 'Dana');
    // The browser shows its own "Leave site?" prompt for a reload.
    expect(reload()).toBe(true);

    // Cancel, Escape and the X all ask first. "Keep editing" loses nothing.
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    const warning = within(screen.getByRole('dialog', { name: 'Discard unsaved changes?' }));
    await user.click(warning.getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByLabelText<HTMLInputElement>('First name').value).toBe('Dana');

    // The reload shortcut is caught and gets our own warning, not the browser's.
    const notCaught = fireEvent.keyDown(window, { key: 'r', metaKey: true });
    expect(notCaught).toBe(false);
    const reloadWarning = within(await screen.findByRole('dialog', { name: 'Reload and lose your changes?' }));
    await user.click(reloadWarning.getByRole('button', { name: 'Keep editing' }));

    await user.keyboard('{Escape}');
    await user.click(await screen.findByRole('button', { name: 'Discard changes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(reload()).toBe(false);
  });

  it('sorts by company from its header menu', async () => {
    const calls = mockApi(({ url }) => (isList(url) ? [200, page(twoContacts)] : undefined));
    renderApp('/');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Company' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Z to A' }));

    await waitFor(() => expect(calls.at(-1)?.url).toContain('sort=company&order=desc'));
  });

  it('does not list tags in the sidebar', async () => {
    mockApi(({ url }) => {
      if (url.includes('/api/tags')) {
        return [200, { items: [{ id: '4', name: 'VIP', contactCount: 12 }] }];
      }
      return isList(url) ? [200, page(twoContacts)] : undefined;
    });
    renderApp('/');

    await screen.findByRole('link', { name: 'Priya Patel' });
    expect(screen.queryByRole('link', { name: /VIP/ })).toBeNull();
  });

  it('hides a column from the Columns menu', async () => {
    mockApi(({ url }) => (isList(url) ? [200, page(twoContacts)] : undefined));
    renderApp('/');
    const user = userEvent.setup();

    expect(await screen.findByRole('columnheader', { name: 'Company' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Columns' }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Company' }));

    await waitFor(() => expect(screen.queryByRole('columnheader', { name: 'Company' })).toBeNull());
  });

  it('sorts from the menu on a column header, and can go back to no sort', async () => {
    const calls = mockApi(({ url }) => (isList(url) ? [200, page(twoContacts)] : undefined));
    renderApp('/');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Created' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Newest first' }));
    await waitFor(() => expect(calls.at(-1)?.url).toContain('sort=createdAt&order=desc'));

    await user.click(screen.getByRole('button', { name: 'Created' }));
    await user.click(await screen.findByRole('menuitem', { name: 'No sort' }));
    await waitFor(() => expect(calls.at(-1)?.url).not.toContain('sort='));
  });

  it('offers A to Z and Z to A on the Name header', async () => {
    const calls = mockApi(({ url }) => (isList(url) ? [200, page(twoContacts)] : undefined));
    renderApp('/');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Name' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Z to A' }));

    await waitFor(() => expect(calls.at(-1)?.url).toContain('sort=name&order=desc'));
  });

  it('hides a sortable column from its own header menu', async () => {
    mockApi(({ url }) => (isList(url) ? [200, page(twoContacts)] : undefined));
    renderApp('/');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Company' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Hide column' }));

    await waitFor(() => expect(screen.queryByRole('columnheader', { name: 'Company' })).toBeNull());
  });

  it('gives Phone and Tags plain headers, since they cannot be sorted', async () => {
    mockApi(({ url }) => (isList(url) ? [200, page(twoContacts)] : undefined));
    renderApp('/');

    expect(await screen.findByRole('columnheader', { name: 'Phone' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Tags' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Phone' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tags' })).toBeNull();
  });

  it('adds a contact from the dialog and opens the new profile', async () => {
    const created = makeContact({ id: '99', firstName: 'Dana', lastName: 'Lee', tags: [] });
    const calls = mockApi(({ url, method }) => {
      if (method === 'POST') return [201, created];
      if (url.endsWith('/api/contacts/99')) return [200, created];
      return isList(url) ? [200, page(twoContacts)] : undefined;
    });
    renderApp('/');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Add contact' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Add contact' }));

    // Nothing is sent while the form is invalid.
    await user.click(dialog.getByRole('button', { name: 'Add contact' }));
    expect(dialog.getByText('First name is required')).toBeTruthy();
    expect(calls.some((call) => call.method === 'POST')).toBe(false);

    await user.type(dialog.getByLabelText('First name'), 'Dana');
    await user.type(dialog.getByLabelText('Last name'), 'Lee');
    await user.type(dialog.getByLabelText('Email'), 'dana@x.io');
    await user.click(dialog.getByRole('button', { name: 'Add contact' }));

    expect(await screen.findByRole('heading', { name: 'Dana Lee' })).toBeTruthy();
    expect(calls.find((call) => call.method === 'POST')).toMatchObject({
      url: '/api/contacts',
      body: { firstName: 'Dana', lastName: 'Lee', email: 'dana@x.io' },
    });
  });

  it('shows the server answer when the email of the new contact is already used', async () => {
    mockApi(({ url, method }) => {
      if (method === 'POST') {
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
      return isList(url) ? [200, page(twoContacts)] : undefined;
    });
    renderApp('/');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Add contact' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Add contact' }));
    await user.type(dialog.getByLabelText('First name'), 'Dana');
    await user.type(dialog.getByLabelText('Last name'), 'Lee');
    await user.type(dialog.getByLabelText('Email'), 'taken@x.io');
    await user.click(dialog.getByRole('button', { name: 'Add contact' }));

    expect(await dialog.findByText('Another contact already uses this email')).toBeTruthy();
  });

  describe('the bulk bar and selecting everything that matches', () => {
    const fortyMatch = () => page(twoContacts, { total: { count: 40 } });

    it('offers to select all matching contacts, and tags them in batches until done', async () => {
      let batches = 0;
      const calls = mockApi(({ url, method }) => {
        if (method === 'POST') {
          batches += 1;
          // The server works through the selection a batch at a time.
          const tag = { id: '2', name: 'VIP' };
          return batches === 1
            ? [
                200,
                { tag, requested: 30, added: 30, alreadyTagged: 0, notFound: [], hasMore: true },
              ]
            : [
                200,
                { tag, requested: 10, added: 10, alreadyTagged: 0, notFound: [], hasMore: false },
              ];
        }
        return isList(url) ? [200, fortyMatch()] : undefined;
      });
      renderApp('/?q=priya');
      const user = userEvent.setup();

      await user.click(await screen.findByLabelText('Select Priya Patel'));
      const bar = within(screen.getByRole('region', { name: 'Bulk actions' }));
      expect(bar.getByText('1 selected')).toBeTruthy();

      await user.click(bar.getByRole('button', { name: 'Select all 40 contacts' }));
      expect(bar.getByText('All 40 contacts selected')).toBeTruthy();

      // Tagging now sends the filter, not a list of ids, and repeats while there is more.
      await user.type(bar.getByLabelText('Tag for 40 selected'), 'VIP');
      await user.click(bar.getByRole('button', { name: 'Add tag' }));

      expect(await screen.findByText('Added "VIP" to 40 contacts.')).toBeTruthy();
      const posts = calls.filter((call) => call.method === 'POST');
      expect(posts).toHaveLength(2);
      expect(posts[0]?.body).toEqual({ filter: { q: 'priya' }, name: 'VIP' });
    });

    it('exports all matching contacts through the server, and blocks Delete with a reason', async () => {
      mockApi(({ url }) => (isList(url) ? [200, fortyMatch()] : undefined));
      renderApp('/?q=priya');
      const user = userEvent.setup();

      await user.click(await screen.findByLabelText('Select Priya Patel'));
      await user.click(screen.getByRole('button', { name: 'Select all 40 contacts' }));

      const exportLink = screen.getByRole('link', { name: 'Export' });
      expect(exportLink.getAttribute('href')).toBe('/api/contacts/export?q=priya');

      const deleteButton = screen.getByRole('button', { name: 'Delete' }) as HTMLButtonElement;
      expect(deleteButton.disabled).toBe(true);
      await user.hover(deleteButton.parentElement!);
      expect((await screen.findByRole('tooltip')).textContent).toMatch(/too risky/);
    });

    it('can select everything when far more contacts match than are on the page', async () => {
      mockApi(({ url }) =>
        isList(url) ? [200, page(twoContacts, { total: { count: 48213 } })] : undefined,
      );
      renderApp('/');
      const user = userEvent.setup();

      await user.click(await screen.findByLabelText('Select Priya Patel'));
      await user.click(screen.getByRole('button', { name: 'Select all 48,213 contacts' }));

      expect(screen.getByText('All 48,213 contacts selected')).toBeTruthy();
    });

    it('goes back to a page selection when a row is unticked', async () => {
      mockApi(({ url }) => (isList(url) ? [200, fortyMatch()] : undefined));
      renderApp('/');
      const user = userEvent.setup();

      await user.click(await screen.findByLabelText('Select all on this page'));
      await user.click(screen.getByRole('button', { name: 'Select all 40 contacts' }));
      await user.click(screen.getByLabelText('Select Priya Patel'));

      expect(screen.queryByText('All 40 contacts selected')).toBeNull();
      expect(screen.getByText('1 selected')).toBeTruthy();
    });

    it('keeps search and filters usable while rows are selected', async () => {
      mockApi(({ url }) => (isList(url) ? [200, fortyMatch()] : undefined));
      renderApp('/');
      const user = userEvent.setup();

      await user.click(await screen.findByLabelText('Select Priya Patel'));

      expect(screen.getByLabelText('Search')).toBeTruthy();
      expect(screen.getByRole('button', { name: /Filters/ })).toBeTruthy();
    });
  });

  describe('keeping rows compact', () => {
    it('shows three tags and folds the rest into "+N", listed on hover', async () => {
      const tags = ['Customer', 'Lead', 'Partner', 'Prospect', 'VIP'].map((name, index) => ({
        id: String(index + 1),
        name,
      }));
      mockApi(({ url }) => (isList(url) ? [200, page([makeContact({ tags })])] : undefined));
      renderApp('/');
      const user = userEvent.setup();

      const more = await screen.findByRole('button', { name: '2 more tags: Prospect, VIP' });
      expect(more.textContent).toBe('+2');
      // Only the first three are written out in the row.
      const row = within(more.closest('tr')!);
      expect(row.getByText('Partner')).toBeTruthy();
      expect(row.queryByText('VIP')).toBeNull();

      await user.hover(more);
      expect((await screen.findByRole('tooltip')).textContent).toContain('Prospect, VIP');
    });

    it('shows the full text on hover when a value is cut short', async () => {
      // jsdom does no layout, so pretend every element is narrower than its text.
      vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(300);
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
      const email = 'a.very.long.address.that.does.not.fit@example-company.test';
      mockApi(({ url }) => (isList(url) ? [200, page([makeContact({ email })])] : undefined));
      renderApp('/');
      const user = userEvent.setup();

      await user.hover(await screen.findByText(email));

      expect((await screen.findByRole('tooltip')).textContent).toContain(email);
      vi.restoreAllMocks();
    });

    it('shows no tooltip when the text fits', async () => {
      mockApi(({ url }) => (isList(url) ? [200, page([makeContact()])] : undefined));
      renderApp('/');
      const user = userEvent.setup();

      await user.hover(await screen.findByText('priya@acme.test'));
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(screen.queryByRole('tooltip')).toBeNull();
    });
  });

  describe('filling in a missing detail from the row', () => {
    const incomplete = makeContact({
      id: '8',
      firstName: 'Aarav',
      lastName: 'Ahmed',
      phone: null,
      tags: [],
    });

    it('adds a phone number without leaving the list', async () => {
      const calls = mockApi(({ url, method }) => {
        if (method === 'PATCH') return [200, { ...incomplete, phone: '415 555 0100', version: 2 }];
        return isList(url) ? [200, page([incomplete])] : undefined;
      });
      renderApp('/');
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: 'Add phone for Aarav Ahmed' }));
      await user.type(screen.getByLabelText('Phone for Aarav Ahmed'), '415 555 0100');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(calls.find((call) => call.method === 'PATCH')).toMatchObject({
          url: '/api/contacts/8',
          body: { version: 1, phone: '415 555 0100' },
        }),
      );
    });

    it('refuses an invalid value before calling the server', async () => {
      const calls = mockApi(({ url }) => (isList(url) ? [200, page([incomplete])] : undefined));
      renderApp('/');
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: 'Add phone for Aarav Ahmed' }));
      await user.type(screen.getByLabelText('Phone for Aarav Ahmed'), '12');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(screen.getByText('Phone must have 7 to 15 digits')).toBeTruthy();
      expect(calls.some((call) => call.method === 'PATCH')).toBe(false);
    });

    it('adds a tag to a contact that has none', async () => {
      const calls = mockApi(({ url, method }) => {
        if (method === 'POST') return [200, { ...incomplete, tags: [{ id: '2', name: 'VIP' }] }];
        return isList(url) ? [200, page([incomplete])] : undefined;
      });
      renderApp('/');
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: 'Add tag for Aarav Ahmed' }));
      await user.type(screen.getByLabelText('Tag for Aarav Ahmed'), 'VIP');
      await user.click(screen.getByRole('button', { name: 'Add tag' }));

      await waitFor(() =>
        expect(calls.find((call) => call.method === 'POST')).toMatchObject({
          url: '/api/contacts/8/tags',
          body: { name: 'VIP' },
        }),
      );
    });
  });

  it('follows the next-page cursor', async () => {
    const calls = mockApi(({ url }) =>
      isList(url)
        ? [200, page(twoContacts, { pageInfo: { nextCursor: 'abc', prevCursor: null } })]
        : undefined,
    );
    renderApp('/');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Next' }));

    await waitFor(() => expect(calls.at(-1)?.url).toContain('cursor=abc'));
    expect((screen.getByRole('button', { name: 'Previous' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('adds a tag to the selected contacts', async () => {
    const calls = mockApi(({ url, method }) => {
      if (method === 'POST') {
        return [
          200,
          { tag: { id: '2', name: 'VIP' }, requested: 2, added: 1, alreadyTagged: 1, notFound: [] },
        ];
      }
      return isList(url) ? [200, page(twoContacts)] : undefined;
    });
    renderApp('/');
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText('Select Priya Patel'));
    await user.click(screen.getByLabelText('Select Aarav Ahmed'));
    await user.type(screen.getByLabelText('Tag for 2 selected'), 'VIP');
    await user.click(screen.getByRole('button', { name: 'Add tag' }));

    expect(await screen.findByText(/Added "VIP" to 1 contact/)).toBeTruthy();
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
      contactIds: ['7', '8'],
      name: 'VIP',
    });
  });
});
