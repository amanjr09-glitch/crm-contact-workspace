import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeContact, mockApi, renderApp } from '../../test/renderApp';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const entry = (id: string, contactName: string, more: object) => ({
  id,
  contactId: '7',
  contactName,
  createdAt: '2026-01-02T00:00:00.000Z',
  ...more,
});

const newest = entry('3', 'Ann Lee', {
  type: 'CONTACT_UPDATED',
  details: { changes: { company: { from: 'Acme', to: 'Globex' } } },
});
const older = entry('2', 'Ben Ray', { type: 'TAG_ADDED', details: { tagName: 'VIP' } });

describe('the workspace activity page', () => {
  it('lists changes to every contact and loads older ones on request', async () => {
    const calls = mockApi(({ url }) => {
      if (url.includes('/api/activity') && url.includes('before=3')) {
        return [200, { items: [older], nextBefore: null }];
      }
      if (url.includes('/api/activity')) return [200, { items: [newest], nextBefore: '3' }];
      return undefined;
    });
    renderApp('/activity');
    const user = userEvent.setup();

    const row = (await screen.findByText('Ann Lee')).closest('tr')!;
    expect(within(row).getByText('Contact updated')).toBeTruthy();
    expect(within(row).getByText('Company changed from "Acme" to "Globex"')).toBeTruthy();
    expect(within(row).getByRole('link', { name: 'Ann Lee' }).getAttribute('href')).toBe(
      '/contacts/7',
    );

    await user.click(screen.getByRole('button', { name: 'Load older activity' }));

    const olderRow = (await screen.findByText('Ben Ray')).closest('tr')!;
    expect(within(olderRow).getByText('Tag "VIP" added')).toBeTruthy();
    // Nothing older is left, so the button goes away.
    expect(screen.queryByRole('button', { name: 'Load older activity' })).toBeNull();
    expect(calls.some((call) => call.url.includes('before=3'))).toBe(true);
  });

  it('says so when nothing has happened yet', async () => {
    mockApi(({ url }) =>
      url.includes('/api/activity') ? [200, { items: [], nextBefore: null }] : undefined,
    );
    renderApp('/activity');

    expect(await screen.findByText('No activity yet')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Nothing found' })).toBeTruthy();
  });

  it('shows a failed load with a way to retry', async () => {
    mockApi(({ url }) =>
      url.includes('/api/activity')
        ? [500, { error: { code: 'INTERNAL', message: 'Something went wrong.' } }]
        : undefined,
    );
    renderApp('/activity');

    expect(await screen.findByRole('img', { name: 'Something broke' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('is reachable from the sidebar', async () => {
    mockApi(({ url }) => {
      if (url.includes('/api/activity')) return [200, { items: [newest], nextBefore: null }];
      if (url.includes('/api/contacts?')) {
        return [
          200,
          {
            items: [makeContact()],
            pageInfo: { nextCursor: null, prevCursor: null },
            total: { count: 1, isCapped: false },
          },
        ];
      }
      return undefined;
    });
    renderApp('/');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('link', { name: 'Activity' }));

    expect(await screen.findByRole('heading', { name: 'Activity' })).toBeTruthy();
  });
});
