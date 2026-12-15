/**
 * @file HTTP utilities
 * @module utils/http
 */

/** Default timeout for HTTP fetches (ms). */
export const DEFAULT_FETCH_TIMEOUT = 10000;

export interface FetchJsonOptions {
  /** Extra request headers. */
  headers?: Record<string, string>;
  /** Abort after this many ms (default 10000). */
  timeoutMs?: number;
  /** Redirect mode (default `follow`). Use `manual` / `error` to refuse redirects. */
  redirect?: 'follow' | 'manual' | 'error';
  /** Maximum response body size in bytes (default 1 MiB). */
  maxBytes?: number;
}

/**
 * Fetches JSON data from a URL with a timeout and a body size cap.
 * Any non-2xx status (including a 3xx when redirects are not followed) is an error.
 * @param url URL to fetch from
 * @returns Parsed JSON data
 */
export async function fetchJson<T>(url: string, options: FetchJsonOptions = {}): Promise<T> {
  const response = await fetch(url, {
    method: 'GET',
    headers: options.headers,
    redirect: options.redirect ?? 'follow',
    signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT),
  });
  if (response.type === 'opaqueredirect' || response.status < 200 || response.status >= 300) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  const maxBytes = options.maxBytes ?? 1024 * 1024;
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel().catch(() => {});
    throw new Error('HTTP response too large');
  }
  // Stream the body and stop as soon as it exceeds maxBytes (a chunked body has
  // no content-length). The fetch signal's timeout also aborts this read.
  const text = await readBodyCapped(response, maxBytes);
  return JSON.parse(text) as T;
}

async function readBodyCapped(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error('HTTP response too large');
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}
