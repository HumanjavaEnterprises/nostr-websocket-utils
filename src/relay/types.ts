/**
 * @file Platform-free relay types (browser, phone webview, worker, Node 22+)
 * @module relay/types
 */

/**
 * The subset of the WHATWG WebSocket the relay client needs. The platform
 * `WebSocket` (browsers, React Native, Node 22+, Deno, Bun, workers) satisfies it.
 */
export interface SocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: { code?: number; reason?: string }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
}

/** Creates a socket for a relay URL. Defaults to `new globalThis.WebSocket(url)`. */
export type SocketFactory = (url: string) => SocketLike;

/**
 * Connection state of one relay.
 * - `idle`: created, not connected yet
 * - `connecting` / `reconnecting`: a socket is opening, or a retry is scheduled
 * - `open`: ready; subscriptions are active
 * - `paused`: closed on purpose by `pause()`; subscriptions and queue kept
 * - `failed`: reconnect attempts exhausted; call `connect()` to try again
 * - `closed`: terminal, after `close()`
 */
export type RelayState = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'paused' | 'failed' | 'closed';

/** A signed Nostr event (NIP-01). */
export interface RelayEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

/** A NIP-01 subscription filter. */
export interface Filter {
  ids?: string[];
  authors?: string[];
  kinds?: number[];
  since?: number;
  until?: number;
  limit?: number;
  search?: string;
  [tag: `#${string}`]: string[] | undefined;
}

/** Result of a publish, from the relay's `["OK", id, accepted, message]`. */
export interface PublishResult {
  accepted: boolean;
  message: string;
  relay: string;
}

export interface SubscribeHandlers {
  /** Called for each event delivered on this subscription. */
  onEvent: (event: RelayEvent, relay: string) => void;
  /** Called once, when stored events are exhausted (EOSE). */
  onEose?: () => void;
  /** Called when the relay ends the subscription with `["CLOSED", id, reason]`. */
  onClosed?: (reason: string, relay: string) => void;
}

export interface SubscribeOptions {
  /** Subscription id. Generated when omitted. */
  id?: string;
}

export interface SubscriptionHandle {
  readonly id: string;
  /** Stop the subscription (sends CLOSE if connected). Idempotent. */
  close(): void;
}

export interface ReconnectOptions {
  /** First backoff ceiling in ms. Default 500. */
  initialMs?: number;
  /** Maximum backoff ceiling in ms. Default 30000. */
  maxMs?: number;
  /** Attempts before giving up (state `failed`). Default Infinity. */
  maxAttempts?: number;
  /**
   * A socket must stay open this many ms before the attempt count and backoff
   * reset. Default 5000. Inbound frames do not count, so a relay that accepts,
   * sends a NOTICE and drops still reaches `maxAttempts`.
   */
  stableMs?: number;
}

/** Raised when a queued publish is evicted because the send queue is full. */
export class QueueOverflowError extends Error {
  constructor() {
    super('Send queue full; oldest item dropped');
    this.name = 'QueueOverflowError';
  }
}

/** Raised for publishes still pending when a connection is closed or fails. */
export class ConnectionClosedError extends Error {
  constructor(message = 'Relay connection closed') {
    super(message);
    this.name = 'ConnectionClosedError';
  }
}

/** Raised when a relay does not answer a publish with OK in time. */
export class PublishTimeoutError extends Error {
  constructor() {
    super('Timed out waiting for relay OK');
    this.name = 'PublishTimeoutError';
  }
}
