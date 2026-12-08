import {hc} from 'hono/client';

import {xsrfHeader} from '../platform/browser';
import type {AppType} from '../server/app';

/**
 * The typed Site API client for the browser: same origin, so the visitor's
 * cookies ride along and `sameOrigin` sees a same-origin request. It also
 * sends the community's CSRF token, which a Site API route that forwards a
 * member write to the platform passes on (`POST /uploads`). Only the TYPE of
 * the server app is imported — no server code reaches the browser.
 */
export const api = hc<AppType>('/', {headers: xsrfHeader})['site-api'];

export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof Error && typeof error.message === 'string' && error.message.trim()) return error.message;
  if (typeof error === 'string' && error.trim()) return error;
  if (error && typeof error === 'object') {
    const value = error as {message?: unknown; error?: unknown};
    if (typeof value.message === 'string' && value.message.trim()) return value.message;
    if (typeof value.error === 'string' && value.error.trim()) return value.error;
    try {
      const serialized = JSON.stringify(error);
      if (serialized && serialized !== '{}') return serialized;
    } catch {
      // Keep the readable fallback when an error object cannot be serialized.
    }
  }
  return fallback;
}

/** The JSON body of a Site API response, or an Error carrying its message. */
export async function read<T>(response: Promise<Response>): Promise<T> {
  const res = await response;
  const body = (await res.json().catch(() => null)) as (T & {message?: unknown; error?: unknown}) | null;
  if (!res.ok) {
    const message = errorMessage(body, `Request failed (${res.status})`);
    throw new Error(message);
  }
  return body as T;
}
