// Known, understood network noise. Never hidden: smoke reports these separately as "expected".
export const EXPECTED_HTTP = [
  {
    method: 'POST',
    pathEndsWith: '/auth/refresh',
    status: 401,
    why: 'Logged-out visitor: the app silently tries to restore a session and gets 401.',
  },
];
export const isExpected = (method, url, status) =>
  EXPECTED_HTTP.find(
    (e) => e.method === method && url.endsWith(e.pathEndsWith) && e.status === status,
  );
