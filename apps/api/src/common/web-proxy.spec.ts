import type { Request, Response } from 'express';
import { PROXY_CLIENT_IP_HEADER, PROXY_SECRET_HEADER, webProxyClientIp } from './web-proxy';

const SECRET = 'a-shared-secret-of-at-least-32-characters';

function run(secret: string, headers: Record<string, string>): Request {
  const req = { headers: { ...headers } } as unknown as Request;
  Object.defineProperty(req, 'ip', { value: '10.0.0.9', configurable: true, writable: true });
  Object.defineProperty(req, 'ips', { value: [], configurable: true, writable: true });
  let called = false;
  webProxyClientIp(secret)(req, {} as Response, () => (called = true));
  expect(called).toBe(true);
  return req;
}

describe('webProxyClientIp', () => {
  it('uses the forwarded client IP when the secret matches', () => {
    const req = run(SECRET, { [PROXY_SECRET_HEADER]: SECRET, [PROXY_CLIENT_IP_HEADER]: '203.0.113.7' });
    expect(req.ip).toBe('203.0.113.7');
    expect(req.ips).toEqual(['203.0.113.7']);
  });

  it('ignores a wrong secret, a malformed IP, and any request when no secret is configured', () => {
    const cases: Array<[string, Record<string, string>]> = [
      [SECRET, { [PROXY_SECRET_HEADER]: 'wrong', [PROXY_CLIENT_IP_HEADER]: '203.0.113.7' }],
      [SECRET, { [PROXY_SECRET_HEADER]: SECRET, [PROXY_CLIENT_IP_HEADER]: 'not-an-ip' }],
      ['', { [PROXY_SECRET_HEADER]: '', [PROXY_CLIENT_IP_HEADER]: '203.0.113.7' }],
    ];
    for (const [secret, headers] of cases) expect(run(secret, headers).ip).toBe('10.0.0.9');
  });

  it('always strips both headers', () => {
    const req = run(SECRET, { [PROXY_SECRET_HEADER]: SECRET, [PROXY_CLIENT_IP_HEADER]: '203.0.113.7' });
    expect(req.headers[PROXY_SECRET_HEADER]).toBeUndefined();
    expect(req.headers[PROXY_CLIENT_IP_HEADER]).toBeUndefined();
  });
});
