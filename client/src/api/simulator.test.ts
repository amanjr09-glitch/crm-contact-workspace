import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetSimulator, setSimulator } from '../lib/simulatorSettings';
import { makeContact } from '../test/renderApp';
import { ApiError, request } from './client';
import { updateContact } from './contacts';
import { teammateEdit } from './teammate';

/** Records every call and answers with the contact, whose version goes up on each PATCH. */
function fakeFetch() {
  let contact = makeContact({ version: 1 });
  const calls: { method: string; url: string; body?: Record<string, unknown> }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, url, body });
      if (method === 'PATCH') {
        const { version, ...changes } = body as { version: number };
        if (version !== contact.version) {
          return new Response(
            JSON.stringify({
              error: {
                code: 'VERSION_CONFLICT',
                message: 'Changed.',
                details: { current: contact },
              },
            }),
            { status: 409 },
          );
        }
        contact = { ...contact, ...changes, version: contact.version + 1 };
      }
      return new Response(JSON.stringify(contact), { status: 200 });
    }),
  );
  return calls;
}

afterEach(() => {
  resetSimulator();
  vi.unstubAllGlobals();
});

describe('simulated network', () => {
  it('leaves requests alone by default', async () => {
    const calls = fakeFetch();
    await request('/api/contacts/7');
    expect(calls).toHaveLength(1);
  });

  it('offline: every request fails without reaching the server', async () => {
    const calls = fakeFetch();
    setSimulator({ offline: true });

    const error = await request('/api/contacts/7').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
    expect(calls).toHaveLength(0);
  });

  it('fails the chosen share of requests, as a server error when asked to', async () => {
    const calls = fakeFetch();
    setSimulator({ failRate: 1, failType: 'server' });

    const error = await request('/api/contacts/7').catch((caught: unknown) => caught);

    expect(error).toMatchObject({ status: 503, code: 'SIMULATED_ERROR' });
    expect(calls).toHaveLength(0);
  });

  it('never touches requests marked as the simulator own', async () => {
    const calls = fakeFetch();
    setSimulator({ offline: true, failRate: 1 });

    await request('/api/contacts/7', { raw: true });

    expect(calls).toHaveLength(1);
  });
});

describe('teammateEdit', () => {
  it('loads the contact, then saves a change based on the version it loaded', async () => {
    const calls = fakeFetch();

    const edit = await teammateEdit('7');

    expect(calls.map((call) => call.method)).toEqual(['GET', 'PATCH']);
    expect(calls[1]?.body).toMatchObject({ version: 1 });
    expect(edit?.note).toMatch(/changed the (company|phone)/);
  });
});

describe('simulated conflicts', () => {
  it('with the conflict chance at 100%, a teammate saves first and my save is refused', async () => {
    const calls = fakeFetch();
    setSimulator({ conflictRate: 1 });

    const error = await updateContact('7', 1, { company: 'Mine' }).catch(
      (caught: unknown) => caught,
    );

    // The teammate's load and save, then mine arriving with a version that is now stale.
    expect(calls.map((call) => call.method)).toEqual(['GET', 'PATCH', 'PATCH']);
    expect(error).toMatchObject({ status: 409, code: 'VERSION_CONFLICT' });
  });

  it('with the conflict chance at 0%, my save goes straight through', async () => {
    const calls = fakeFetch();

    await updateContact('7', 1, { company: 'Mine' });

    expect(calls.map((call) => call.method)).toEqual(['PATCH']);
  });
});
