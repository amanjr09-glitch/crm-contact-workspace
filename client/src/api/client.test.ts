import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, request } from './client';

const respondWith = (status: number, body: unknown) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }),
    ),
  );

afterEach(() => vi.unstubAllGlobals());

describe('request', () => {
  it('returns the parsed JSON body on success', async () => {
    respondWith(200, { id: '1' });

    expect(await request('/api/contacts/1')).toEqual({ id: '1' });
  });

  it('sends a JSON body with the right header', async () => {
    respondWith(200, {});

    await request('/api/contacts/1', { method: 'PATCH', body: { version: 1 } });

    expect(fetch).toHaveBeenCalledWith(
      '/api/contacts/1',
      expect.objectContaining({
        method: 'PATCH',
        body: '{"version":1}',
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  });

  it('turns an error response into an ApiError with the server code and details', async () => {
    respondWith(409, {
      error: {
        code: 'VERSION_CONFLICT',
        message: 'Changed by someone else.',
        details: { current: { version: 2 } },
      },
    });

    const error = await request('/api/contacts/1').catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      code: 'VERSION_CONFLICT',
      message: 'Changed by someone else.',
      details: { current: { version: 2 } },
    });
  });

  it('copes with an error response that is not JSON, such as a proxy error page', async () => {
    respondWith(502, '<html>Bad Gateway</html>');

    const error = await request('/api/contacts').catch((e) => e);

    expect(error).toMatchObject({ status: 502, code: 'UNKNOWN_ERROR' });
  });

  it('reports a failed connection as NETWORK_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    const error = await request('/api/contacts').catch((e) => e);

    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});
