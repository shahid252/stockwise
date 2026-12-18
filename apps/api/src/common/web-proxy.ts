import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

export const PROXY_SECRET_HEADER = 'x-stockwise-proxy';
export const PROXY_CLIENT_IP_HEADER = 'x-stockwise-client-ip';

const digest = (value: string): Buffer => createHash('sha256').update(value).digest();

/**
 * The web app's server forwards /api to this API, so every browser request reaches it from the
 * same address. When the request proves it came from that server (the shared secret), the client
 * IP it names replaces req.ip, and rate limits and logs apply per visitor again.
 *
 * Both headers are always removed, so nothing downstream can read or trust them otherwise.
 */
export function webProxyClientIp(secret: string): RequestHandler {
  const expected = secret ? digest(secret) : null;

  return (req: Request, _res: Response, next: NextFunction) => {
    const presented = req.headers[PROXY_SECRET_HEADER];
    const clientIp = req.headers[PROXY_CLIENT_IP_HEADER];
    delete req.headers[PROXY_SECRET_HEADER];
    delete req.headers[PROXY_CLIENT_IP_HEADER];

    if (
      expected &&
      typeof presented === 'string' &&
      typeof clientIp === 'string' &&
      isIP(clientIp) !== 0 &&
      timingSafeEqual(digest(presented), expected) // equal-length digests: no length leak
    ) {
      // req.ip and req.ips are getters on Express's request prototype; shadow them per request.
      Object.defineProperty(req, 'ip', { value: clientIp, configurable: true });
      Object.defineProperty(req, 'ips', { value: [clientIp], configurable: true });
    }
    next();
  };
}
