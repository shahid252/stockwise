import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, session } from './api-client';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const user = { id: 'u1', email: 'a@example.com', name: 'A', role: 'ADMIN', status: 'ACTIVE', lastLoginAt: null, createdAt: '' };

describe('API client', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    session.setAccessToken('old-token');
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    session.onExpired(null);
    session.onRefreshed(null);
  });

  it('unwraps the data envelope and sends the token and time zone', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { data: { ok: true } }));
    await expect(api.get('/settings')).resolves.toEqual({ ok: true });
    const [, init] = fetchMock.mock.calls[0]!;
    const headers = new Headers(init?.headers);
    expect(headers.get('Authorization')).toBe('Bearer old-token');
    expect(headers.get('X-Timezone')).toBeTruthy();
    expect(init?.credentials).toBe('include');
  });

  it('turns the error envelope into an ApiError with code and details', async () => {
    fetchMock.mockResolvedValueOnce(
      json(409, { error: { code: 'INSUFFICIENT_STOCK', message: 'Only 3 available.', details: [{ productId: 'p1', message: 'x' }] } }),
    );
    const error = await api.post('/orders', {}).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'INSUFFICIENT_STOCK', message: 'Only 3 available.' });
  });

  it('refreshes once on a 401 and retries, even for several requests at the same time', async () => {
    const refreshed = vi.fn();
    session.onRefreshed(refreshed);
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) return json(200, { data: { accessToken: 'new-token', expiresIn: 900, user } });
      const auth = new Headers(init?.headers).get('Authorization');
      return auth === 'Bearer new-token' ? json(200, { data: url }) : json(401, { error: { code: 'UNAUTHENTICATED', message: 'Expired' } });
    });

    const results = await Promise.all([api.get('/products'), api.get('/orders')]);
    expect(results).toEqual([expect.stringContaining('/products'), expect.stringContaining('/orders')]);
    const refreshCalls = fetchMock.mock.calls.filter(([input]) => String(input).endsWith('/auth/refresh'));
    expect(refreshCalls).toHaveLength(1);
    expect(refreshed).toHaveBeenCalledTimes(1);
  });

  it('signs out when the refresh fails', async () => {
    const expired = vi.fn();
    session.onExpired(expired);
    fetchMock.mockImplementation(async () => json(401, { error: { code: 'UNAUTHENTICATED', message: 'Expired' } }));
    await expect(api.get('/products')).rejects.toBeInstanceOf(ApiError);
    expect(expired).toHaveBeenCalledTimes(1);
  });
});
