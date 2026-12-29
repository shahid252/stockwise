// Safety guard: the QA agent only ever talks to a machine-local app, never to live/production.
const LOCAL = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function assertLocalUrl(raw, label) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${label} is not a valid URL: ${raw}`);
  }
  if (!LOCAL.has(url.hostname)) {
    throw new Error(
      `Refusing ${label} "${url.origin}": the QA agent only runs against localhost. ` +
        'Live/production is read-only territory and is not supported by this agent.',
    );
  }
  return url;
}
