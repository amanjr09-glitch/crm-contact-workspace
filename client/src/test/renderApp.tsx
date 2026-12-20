import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import App from '../App';
import type { Contact } from '../api/types';

/** Renders the whole app at `path`, the way a browser would open that URL. */
export function renderApp(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

export interface ApiCall {
  method: string;
  url: string;
  body?: unknown;
}

/**
 * Replaces `fetch` with a fake backend. `handler` returns [status, body] for a call,
 * or nothing to get an empty 200 list. Every call is recorded in the returned array.
 */
export function mockApi(handler: (call: ApiCall) => [number, unknown] | undefined) {
  const calls: ApiCall[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const call: ApiCall = {
        method: init?.method ?? 'GET',
        url,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      };
      calls.push(call);
      const [status, body] = handler(call) ?? [200, { items: [] }];
      return new Response(JSON.stringify(body), { status });
    }),
  );
  return calls;
}

export const makeContact = (overrides: Partial<Contact> = {}): Contact => ({
  id: '7',
  firstName: 'Priya',
  lastName: 'Patel',
  email: 'priya@acme.test',
  phone: '415 555 0100',
  company: 'Acme',
  avatarUrl: null,
  tags: [{ id: '1', name: 'Lead' }],
  version: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});
