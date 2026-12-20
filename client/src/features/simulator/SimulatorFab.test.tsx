import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Contact } from '../../api/types';
import { resetSimulator } from '../../lib/simulatorSettings';
import { clearSimulatorTarget } from '../../lib/simulatorTarget';
import { makeContact, mockApi, renderApp } from '../../test/renderApp';

afterEach(() => {
  cleanup();
  resetSimulator();
  clearSimulatorTarget();
  vi.unstubAllGlobals();
});

/** A small pretend server that keeps one contact and checks versions like the real one. */
function contactServer() {
  let current: Contact = makeContact({ company: 'Acme', version: 1, tags: [] });
  const calls = mockApi(({ url, method, body }) => {
    if (url.includes('/api/tags') && method === 'GET') {
      return [
        200,
        {
          items: [
            { id: '1', name: 'Lead', contactCount: 3 },
            { id: '2', name: 'VIP', contactCount: 1 },
          ],
        },
      ];
    }
    if (method === 'PATCH') {
      const { version, ...changes } = body as { version: number; company: string };
      if (version !== current.version) {
        return [
          409,
          { error: { code: 'VERSION_CONFLICT', message: 'Changed.', details: { current } } },
        ];
      }
      current = { ...current, ...changes, version: current.version + 1 };
      return [200, current];
    }
    if (method === 'POST' && url.endsWith('/tags')) {
      const { name } = body as { name: string };
      current = { ...current, tags: [...current.tags, { id: name, name }] };
      return [200, current];
    }
    if (url.endsWith('/api/contacts/7')) return [200, current];
    if (url.includes('/api/contacts?')) {
      return [
        200,
        {
          items: [current],
          pageInfo: { nextCursor: null, prevCursor: null },
          total: { count: 1, isCapped: false },
        },
      ];
    }
  });
  return calls;
}

async function openSimulator(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('link', { name: 'Priya Patel' });
  await user.click(screen.getByRole('button', { name: 'Open the simulator' }));
  return within(await screen.findByRole('dialog', { name: 'Simulator' }));
}

describe('conflict simulator (floating button on the contact list)', () => {
  it('lets exactly one of two simultaneous saves win, and the table shows the winner', async () => {
    contactServer();
    renderApp('/');
    const user = userEvent.setup();
    const panel = await openSimulator(user);

    await user.click(panel.getByRole('button', { name: 'Save all at the same time' }));

    expect(await panel.findByText('1 saved, 1 refused')).toBeTruthy();
    expect(panel.getByText(/User B: refused/)).toBeTruthy();
    // The list behind the panel has reloaded and shows what the winner wrote.
    const row = within(screen.getByRole('link', { name: 'Priya Patel' }).closest('tr')!);
    expect(await row.findByText(/^Edited by User A at /)).toBeTruthy();
  });

  it('lets every refused user reload and save again, one after another', async () => {
    const calls = contactServer();
    renderApp('/');
    const user = userEvent.setup();
    const panel = await openSimulator(user);

    await user.click(panel.getByRole('button', { name: 'Save all at the same time' }));
    await panel.findByText('1 saved, 1 refused');
    await user.click(panel.getByRole('button', { name: 'Let the refused users reload and save' }));

    expect(await panel.findByText('2 saved, 0 refused')).toBeTruthy();
    // The retry was based on the version the winner produced.
    const patches = calls.filter((call) => call.method === 'PATCH');
    expect(patches.at(-1)?.body).toMatchObject({
      version: 2,
      company: expect.stringMatching(/^Edited by User B at /),
    });
  });

  it('shows that tags added at the same time never refuse each other', async () => {
    const calls = contactServer();
    renderApp('/');
    const user = userEvent.setup();
    const panel = await openSimulator(user);

    await user.click(panel.getByRole('button', { name: 'Add a tag each, at the same time' }));

    expect(await panel.findByText('2 saved, 0 refused')).toBeTruthy();
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(2);
  });
});

describe('simulator: network and teammates', () => {
  it('a teammate edit from the panel is a real save on a contact that is on screen', async () => {
    const calls = contactServer();
    renderApp('/');
    const user = userEvent.setup();
    const panel = await openSimulator(user);

    await user.click(panel.getByRole('button', { name: 'One teammate edit now' }));

    await waitFor(() => expect(calls.some((call) => call.method === 'PATCH')).toBe(true));
    expect(calls.find((call) => call.method === 'PATCH')?.url).toBe('/api/contacts/7');
  });

  it('going offline makes the next request fail, and the list says so', async () => {
    contactServer();
    renderApp('/');
    const user = userEvent.setup();
    const panel = await openSimulator(user);

    await user.click(panel.getByLabelText(/Offline/));
    await user.type(screen.getByLabelText('Search'), 'x');

    expect(await screen.findByText(/You are offline \(simulated\)/)).toBeTruthy();
  });

  it('Demo settings turns the simulation on, and Reset turns it all off', async () => {
    contactServer();
    renderApp('/');
    const user = userEvent.setup();
    const panel = await openSimulator(user);

    await user.click(panel.getByRole('button', { name: 'Demo settings' }));
    expect(panel.getByText('Failed requests: 10%')).toBeTruthy();
    expect(panel.getByText('Edits per second: 2')).toBeTruthy();

    await user.click(panel.getByRole('button', { name: 'Reset' }));
    expect(panel.getByText('Failed requests: 0%')).toBeTruthy();
    expect(panel.getByText('Edits per second: 0')).toBeTruthy();
  });
});

describe('the simulator stays reachable', () => {
  it('is still there when the list fails to load, so "Offline" can be switched back off', async () => {
    mockApi(({ url }) =>
      url.includes('/api/contacts?')
        ? [500, { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } }]
        : undefined,
    );
    renderApp('/');
    const user = userEvent.setup();

    await screen.findByText('Something went wrong.');
    await user.click(screen.getByRole('button', { name: 'Open the simulator' }));
    const panel = within(await screen.findByRole('dialog', { name: 'Simulator' }));

    expect(panel.getByLabelText(/Offline/)).toBeTruthy();
    // With no contact loaded, the "several users" part explains what it needs.
    expect(panel.getByText(/needs a contact/)).toBeTruthy();
  });

  it('stays open when going offline empties the list', async () => {
    contactServer();
    renderApp('/');
    const user = userEvent.setup();
    const panel = await openSimulator(user);

    await user.click(panel.getByLabelText(/Offline/));
    await user.type(screen.getByLabelText('Search'), 'x');
    await screen.findByText(/You are offline \(simulated\)/);

    // Still open, and switching offline off brings the list back.
    await user.click(panel.getByLabelText(/Offline/));
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: 'Priya Patel' })).toBeTruthy();
  });
});

describe('live updates', () => {
  it('reloads the list and marks the row when the server announces a change', async () => {
    // A stand-in for the browser's EventSource that the test can speak through.
    const sources: { onmessage: ((event: { data: string }) => void) | null; url: string }[] = [];
    vi.stubGlobal(
      'EventSource',
      class {
        onmessage: ((event: { data: string }) => void) | null = null;
        url: string;
        constructor(url: string) {
          this.url = url;
          sources.push(this);
        }
        close() {}
      },
    );
    const calls = contactServer();
    renderApp('/');
    const link = await screen.findByRole('link', { name: 'Priya Patel' });
    const listCalls = () => calls.filter((call) => call.url.includes('/api/contacts?')).length;
    const before = listCalls();

    expect(sources[0]?.url).toBe('/api/events');
    act(() => sources[0]!.onmessage?.({ data: JSON.stringify({ type: 'contact', id: '7' }) }));

    await waitFor(() => expect(listCalls()).toBeGreaterThan(before));
    expect(link.closest('tr')?.hasAttribute('data-live')).toBe(true);
  });

  it('highlights exactly the value that changed', async () => {
    const sources: { onmessage: ((event: { data: string }) => void) | null }[] = [];
    vi.stubGlobal(
      'EventSource',
      class {
        onmessage: ((event: { data: string }) => void) | null = null;
        constructor() {
          sources.push(this);
        }
        close() {}
      },
    );
    contactServer();
    renderApp('/');
    const row = within((await screen.findByRole('link', { name: 'Priya Patel' })).closest('tr')!);
    expect(row.getByText('Acme').closest('[data-changed]')).toBeNull();

    // A teammate changes the company on the server, and the server announces it.
    await fetch('/api/contacts/7', {
      method: 'PATCH',
      body: JSON.stringify({ version: 1, company: 'Globex' }),
    });
    act(() => sources[0]!.onmessage?.({ data: JSON.stringify({ type: 'contact', id: '7' }) }));

    const company = await row.findByText('Globex');
    expect(company.closest('[data-changed]')).not.toBeNull();
    // The phone did not change, so it is not highlighted.
    expect(row.getByText('415 555 0100').closest('[data-changed]')).toBeNull();
  });

  it('ignores a change to a contact that is not on screen', async () => {
    const sources: { onmessage: ((event: { data: string }) => void) | null }[] = [];
    vi.stubGlobal(
      'EventSource',
      class {
        onmessage: ((event: { data: string }) => void) | null = null;
        constructor() {
          sources.push(this);
        }
        close() {}
      },
    );
    const calls = contactServer();
    renderApp('/');
    await screen.findByRole('link', { name: 'Priya Patel' });
    const listCalls = () => calls.filter((call) => call.url.includes('/api/contacts?')).length;
    const before = listCalls();

    act(() => sources[0]!.onmessage?.({ data: JSON.stringify({ type: 'contact', id: '999' }) }));
    await new Promise((resolve) => setTimeout(resolve, 400));

    expect(listCalls()).toBe(before);
  });
});
