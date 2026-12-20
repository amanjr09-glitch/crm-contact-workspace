import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeContact, mockApi, renderApp } from '../../test/renderApp';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const listPage = {
  items: [makeContact()],
  pageInfo: { nextCursor: null, prevCursor: null },
  total: { count: 1, isCapped: false },
};

const csv = (text: string) => new File([text], 'contacts.csv', { type: 'text/csv' });

async function openImport(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Import' }));
  return within(screen.getByRole('dialog', { name: 'Import contacts' }));
}

describe('importing contacts from a CSV file', () => {
  it('shows what the file holds, imports the good rows, and reports the result', async () => {
    const calls = mockApi(({ url, method }) => {
      if (method === 'POST') return [200, { created: 1, duplicates: [1], invalid: [] }];
      return url.includes('/api/contacts?') ? [200, listPage] : undefined;
    });
    renderApp('/');
    const user = userEvent.setup();
    const dialog = await openImport(user);

    await user.upload(
      dialog.getByLabelText('CSV file'),
      csv(
        'First name,Last name,Email,Tags\nAnn,Lee,ann@x.io,VIP; Lead\nBen,Ray,ben@x.io,\n,Nobody,,\n',
      ),
    );

    // Nothing has been sent yet: this is what was found in the file.
    expect(await dialog.findByText('2 contacts ready to import')).toBeTruthy();
    expect(dialog.getByText('1 row will be skipped')).toBeTruthy();
    expect(dialog.getByText(/Line 4: First name is required/)).toBeTruthy();
    expect(calls.some((call) => call.method === 'POST')).toBe(false);

    await user.click(dialog.getByRole('button', { name: 'Import 2 contacts' }));

    expect(await dialog.findByText('1 contact imported')).toBeTruthy();
    expect(dialog.getByText(/Line 3: skipped, this email is already used/)).toBeTruthy();
    expect(calls.find((call) => call.method === 'POST')).toMatchObject({
      url: '/api/contacts/import',
      body: {
        contacts: [
          { firstName: 'Ann', lastName: 'Lee', email: 'ann@x.io', tags: ['VIP', 'Lead'] },
          { firstName: 'Ben', lastName: 'Ray', email: 'ben@x.io' },
        ],
      },
    });
  });

  it('explains a file it cannot use, without offering to import', async () => {
    mockApi(({ url }) => (url.includes('/api/contacts?') ? [200, listPage] : undefined));
    renderApp('/');
    const user = userEvent.setup();
    const dialog = await openImport(user);

    await user.upload(dialog.getByLabelText('CSV file'), csv('Email,Phone\nann@x.io,123\n'));

    expect(await dialog.findByText(/must include First name and Last name/)).toBeTruthy();
    expect(dialog.queryByRole('button', { name: /^Import \d/ })).toBeNull();
  });

  it('sends a large file as several requests', async () => {
    const calls = mockApi(({ url, method, body }) => {
      if (method === 'POST') {
        const { contacts } = body as { contacts: unknown[] };
        return [200, { created: contacts.length, duplicates: [], invalid: [] }];
      }
      return url.includes('/api/contacts?') ? [200, listPage] : undefined;
    });
    renderApp('/');
    const user = userEvent.setup();
    const dialog = await openImport(user);
    const rows = Array.from({ length: 450 }, (_, index) => `Person${index},Test`).join('\n');

    await user.upload(dialog.getByLabelText('CSV file'), csv(`First name,Last name\n${rows}\n`));
    await user.click(await dialog.findByRole('button', { name: 'Import 450 contacts' }));

    expect(await dialog.findByText('450 contacts imported')).toBeTruthy();
    const posts = calls.filter((call) => call.method === 'POST');
    await waitFor(() => expect(posts).toHaveLength(3));
    expect(posts.map((call) => (call.body as { contacts: unknown[] }).contacts.length)).toEqual([
      200, 200, 50,
    ]);
  });
});
