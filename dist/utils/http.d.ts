/**
 * @file HTTP utilities
 * @module utils/http
 */
/** Default timeout for HTTP fetches (ms). */
export declare const DEFAULT_FETCH_TIMEOUT = 10000;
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
export declare function fetchJson<T>(url: string, options?: FetchJsonOptions): Promise<T>;
