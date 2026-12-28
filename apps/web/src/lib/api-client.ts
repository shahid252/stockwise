import type { AuthSession, PageMeta, Paginated } from '@/types/api';

/**
 * The one place the web app talks to the API.
 *
 * - Adds the access token and the viewer's time zone to every request.
 * - Unwraps the `{ data, meta }` envelope and turns the `{ error }` envelope into `ApiError`.
 * - On a 401 it refreshes the session once (all waiting requests share that one refresh) and
 *   retries; if the refresh fails, the registered handler signs the user out.
 *
 * The access token lives in memory only. The refresh token is an HttpOnly cookie the browser
 * sends by itself, so nothing here can read or leak it.
 */

const API_BASE_URL: string = (import.meta.env.VITE_API_URL ?? '/api/v1').replace(/\/+$/, '');

export const TIME_ZONE: string = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** True when the server could not be reached at all. */
  get isNetworkError(): boolean {
    return this.status === 0;
  }
}

/** A message that is safe and useful to show to a person. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.') {
  if (error instanceof ApiError) return error.message || fallback;
  return fallback;
}

/** One entry of an error's `details`: a field-level message, or a per-product stock problem. */
export interface ErrorDetail {
  /** Request field the message belongs to, e.g. `email` or `items.0.quantity`. */
  field?: string;
  message: string;
  /** Set on stock errors: the product that cannot be supplied. */
  productId?: string;
  available?: number;
  requested?: number;
  /** Set on price errors: what the cashier saw and what it is now. */
  expectedPrice?: number;
  currentPrice?: number;
}

export function errorDetails(error: unknown): ErrorDetail[] {
  if (!(error instanceof ApiError) || !Array.isArray(error.details)) return [];
  return error.details.filter(
    (detail): detail is ErrorDetail =>
      typeof detail === 'object' && detail !== null && typeof (detail as ErrorDetail).message === 'string',
  );
}

type QueryValue = string | number | boolean | null | undefined;
export type Query = Record<string, QueryValue | QueryValue[]>;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  query?: Query;
  body?: unknown;
  signal?: AbortSignal;
  /** Skip the refresh-and-retry step (used by the auth calls themselves). */
  skipAuthRefresh?: boolean;
}

let accessToken: string | null = null;
let onSessionExpired: (() => void) | null = null;
let onSessionRefreshed: ((session: AuthSession) => void) | null = null;
let refreshInFlight: Promise<AuthSession | null> | null = null;

export const session = {
  setAccessToken(token: string | null) {
    accessToken = token;
  },
  hasAccessToken() {
    return accessToken !== null;
  },
  /** Called when a refresh fails mid-session: the app should return to the sign-in page. */
  onExpired(handler: (() => void) | null) {
    onSessionExpired = handler;
  },
  /** Called after a silent refresh, so the app can keep its copy of the user current. */
  onRefreshed(handler: ((session: AuthSession) => void) | null) {
    onSessionRefreshed = handler;
  },
};

function buildUrl(path: string, query?: Query): string {
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    const values = Array.isArray(value) ? value : [value];
    for (const item of values) {
      if (item === undefined || item === null || item === '') continue;
      params.append(key, String(item));
    }
  }
  const search = params.toString();
  return search ? `${url}?${search}` : url;
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Timezone': TIME_ZONE,
  };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  try {
    return await fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'include',
      signal: options.signal,
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Cannot reach the server. Check your connection and try again.',
    );
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  let code = 'UNKNOWN_ERROR';
  let message = response.status >= 500 ? 'The server ran into a problem. Please try again.' : '';
  let details: unknown;
  try {
    const payload = (await response.json()) as {
      error?: { code?: string; message?: string; details?: unknown };
    };
    if (payload.error) {
      code = payload.error.code ?? code;
      message = payload.error.message ?? message;
      details = payload.error.details;
    }
  } catch {
    // Not JSON (a proxy error page, for example): keep the generic message.
  }
  return new ApiError(response.status, code, message || `Request failed (${response.status}).`, details);
}

/**
 * Exchange the refresh cookie for a new access token. Concurrent callers share one request, so
 * a burst of 401s cannot rotate the token several times and invalidate each other.
 */
export function refreshSession(): Promise<AuthSession | null> {
  refreshInFlight ??= (async () => {
    try {
      const response = await send('/auth/refresh', { method: 'POST', skipAuthRefresh: true });
      if (!response.ok) return null;
      const payload = (await response.json()) as { data: AuthSession };
      accessToken = payload.data.accessToken;
      onSessionRefreshed?.(payload.data);
      return payload.data;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

async function execute(path: string, options: RequestOptions): Promise<Response> {
  let response = await send(path, options);

  if (response.status === 401 && !options.skipAuthRefresh) {
    const refreshed = await refreshSession();
    if (refreshed) {
      response = await send(path, options);
    } else {
      accessToken = null;
      onSessionExpired?.();
    }
  }

  if (!response.ok) throw await toApiError(response);
  return response;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await execute(path, options);
  if (response.status === 204) return undefined as T;
  const payload = (await response.json()) as { data: T };
  return payload.data;
}

async function requestPage<T>(path: string, options: RequestOptions = {}): Promise<Paginated<T>> {
  const response = await execute(path, options);
  const payload = (await response.json()) as { data: T[]; meta: PageMeta };
  return { data: payload.data, meta: payload.meta };
}

function filenameFrom(response: Response, fallback: string): string {
  const header = response.headers.get('Content-Disposition') ?? '';
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header);
  return match?.[1] ? decodeURIComponent(match[1]) : fallback;
}

/** Fetch a file with the session's credentials and hand it to the browser's download flow. */
async function download(path: string, query?: Query, fallbackName = 'download'): Promise<string> {
  const response = await execute(path, { query });
  const blob = await response.blob();
  const filename = filenameFrom(response, fallbackName);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before releasing the blob.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return filename;
}

export const api = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) =>
    request<T>(path, { query, signal }),
  list: <T>(path: string, query?: Query, signal?: AbortSignal) =>
    requestPage<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown, options?: Pick<RequestOptions, 'skipAuthRefresh'>) =>
    request<T>(path, { method: 'POST', body: body ?? {}, ...options }),
  patch: <T>(path: string, body: unknown) => request<T>(path, { method: 'PATCH', body }),
  delete: <T = void>(path: string) => request<T>(path, { method: 'DELETE' }),
  download,
};
