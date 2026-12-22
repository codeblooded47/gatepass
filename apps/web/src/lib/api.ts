import type { Session } from './types';

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

// Access token lives only in memory (never localStorage) to limit XSS impact.
let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export async function parseApiError(res: Response): Promise<ApiError> {
  let message = `Request failed (${res.status})`;
  let details: unknown;
  try {
    const data = (await res.json()) as { message?: unknown };
    details = data;
    const m = data.message;
    if (Array.isArray(m)) message = m.join('. ');
    else if (typeof m === 'string') message = m;
  } catch {
    // non-JSON body
  }
  return new ApiError(res.status, message, details);
}

let refreshInFlight: Promise<Session | null> | null = null;

/** Rotate the refresh cookie into a fresh access token. Single-flight. */
export function refreshSession(): Promise<Session | null> {
  refreshInFlight ??= (async () => {
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        accessToken = null;
        return null;
      }
      const data = (await res.json()) as Session;
      accessToken = data.accessToken;
      return data;
    } catch {
      accessToken = null;
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

export async function postAuth(
  path: string,
  body?: unknown,
): Promise<Response> {
  return fetch(`/api${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

interface ApiOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  retry?: boolean;
}

/** Authenticated binary download (PDF tickets, exports). Refreshes once on 401. */
export async function apiBlob(
  path: string,
  options: { method?: string; headers?: Record<string, string>; retry?: boolean } = {},
): Promise<Blob> {
  const { method = 'GET', headers: extraHeaders, retry = true } = options;
  const headers: Record<string, string> = { ...extraHeaders };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const res = await fetch(`/api${path}`, {
    method,
    headers,
    credentials: 'include',
  });
  if (res.status === 401 && retry) {
    const session = await refreshSession();
    if (session) return apiBlob(path, { ...options, retry: false });
  }
  if (!res.ok) throw await parseApiError(res);
  return res.blob();
}

/** Authenticated JSON request; transparently refreshes once on 401. */
export async function api<T>(
  path: string,
  options: ApiOptions = {},
): Promise<T> {
  const { method = 'GET', body, headers: extraHeaders, retry = true } = options;
  const headers: Record<string, string> = { ...extraHeaders };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    credentials: 'include',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    const session = await refreshSession();
    if (session) return api<T>(path, { ...options, retry: false });
  }
  if (!res.ok) throw await parseApiError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Authenticated multipart/form-data upload; refreshes once on 401. */
export async function apiUpload<T>(
  path: string,
  formData: FormData,
  retry = true,
): Promise<T> {
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: formData,
  });
  if (res.status === 401 && retry) {
    const session = await refreshSession();
    if (session) return apiUpload<T>(path, formData, false);
  }
  if (!res.ok) throw await parseApiError(res);
  return (await res.json()) as T;
}
