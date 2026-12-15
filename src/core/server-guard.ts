/**
 * @file Screening of inbound client -> relay frames for the server helpers
 * @module core/server-guard
 *
 * Node-only (used by the `ws`-based servers). Protects the server from one
 * client: replies are never queued past `maxBufferedBytes` (a client that does
 * not read is terminated), frames are processed in order with a bounded
 * backlog, verification yields to the event loop between frames so other
 * clients keep being served, and repeated verification failures close the
 * client with 1008.
 */

import { validateMessage } from '../nips/nip-01.js';
import { verifyEvent } from '../crypto/handlers.js';
import type { NostrWSMessage } from '../types/messages.js';

/** Default cap on open subscriptions per connected client. */
export const DEFAULT_MAX_SUBSCRIPTIONS_PER_CLIENT = 20;
/** Default cap on frames waiting to be processed for one client. */
export const DEFAULT_MAX_PENDING_PER_CLIENT = 1000;
/** Default cap on bytes queued for sending to one client before it is terminated. */
export const DEFAULT_MAX_BUFFERED_BYTES = 1024 * 1024;
/** Default number of verification failures (per window) before a client is closed. */
export const DEFAULT_MAX_VERIFICATION_FAILURES = 20;
/** Window for counting verification failures (ms). */
export const VERIFICATION_FAILURE_WINDOW_MS = 60_000;
/** Default time a handler may take for one frame before the queue moves on (ms). */
export const DEFAULT_HANDLER_TIMEOUT_MS = 30_000;

/** WebSocket close code for policy violations. */
const POLICY_VIOLATION = 1008;
/** readyState of a closed socket. */
const CLOSED = 3;
/** How long a closed client gets to finish the close handshake before it is terminated (ms). */
const CLOSE_GRACE_MS = 1000;

const CLIENT_TYPES: ReadonlySet<string> = new Set(['EVENT', 'REQ', 'CLOSE', 'AUTH', 'COUNT']);

export interface ClientMessageGuardOptions {
  /** Verify id + signature of inbound EVENT / AUTH events (default `true`). */
  verifyEvents?: boolean;
  /** Maximum open subscriptions per client (default 20). */
  maxSubscriptionsPerClient?: number;
  /** Terminate a client whose unsent replies exceed this many bytes (default 1 MiB). */
  maxBufferedBytes?: number;
  /** Close a client (1008) after this many failed verifications within 60 s (default 20). */
  maxVerificationFailures?: number;
}

export interface GuardSocket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  terminate?(): void;
  readonly bufferedAmount: number;
  readonly readyState?: number;
  subscriptions: Set<string>;
}

interface GuardState {
  closed: boolean;
  failures: number[];
}

const states = new WeakMap<object, GuardState>();

function stateFor(socket: GuardSocket): GuardState {
  let state = states.get(socket);
  if (!state) {
    state = { closed: false, failures: [] };
    states.set(socket, state);
  }
  return state;
}

/** Close a client for a policy violation; later frames from it are ignored. */
export function closeClient(socket: GuardSocket, reason: string): void {
  const state = stateFor(socket);
  if (state.closed) return;
  state.closed = true;
  try {
    socket.close(POLICY_VIOLATION, reason);
  } catch {
    socket.terminate?.();
    return;
  }
  // A client that does not read never completes the close handshake: drop it.
  const timer = setTimeout(() => {
    if (socket.readyState !== CLOSED) socket.terminate?.();
  }, CLOSE_GRACE_MS);
  (timer as { unref?: () => void }).unref?.();
}

/** Whether the guard has already closed this client. */
export function isClientClosed(socket: GuardSocket): boolean {
  return stateFor(socket).closed;
}

/**
 * Send a reply unless the client has stopped reading: if its unsent data is
 * over `maxBufferedBytes`, the socket is terminated instead.
 */
export function reply(socket: GuardSocket, frame: unknown[], options: ClientMessageGuardOptions): void {
  const state = stateFor(socket);
  if (state.closed) return;
  if (socket.bufferedAmount > (options.maxBufferedBytes ?? DEFAULT_MAX_BUFFERED_BYTES)) {
    state.closed = true;
    if (socket.terminate) socket.terminate();
    else socket.close(POLICY_VIOLATION, 'not reading');
    return;
  }
  try {
    socket.send(JSON.stringify(frame));
  } catch {
    // socket already closing
  }
}

function recordVerificationFailure(socket: GuardSocket, options: ClientMessageGuardOptions): void {
  const state = stateFor(socket);
  const now = Date.now();
  state.failures = state.failures.filter(t => now - t < VERIFICATION_FAILURE_WINDOW_MS);
  state.failures.push(now);
  if (state.failures.length >= (options.maxVerificationFailures ?? DEFAULT_MAX_VERIFICATION_FAILURES)) {
    closeClient(socket, 'too many invalid events');
  }
}

/**
 * Parse and check one client frame. Returns the message to hand to `onMessage`,
 * or `null` after answering the client (NOTICE / OK false / CLOSED) itself.
 */
export async function screenClientMessage(
  raw: string,
  socket: GuardSocket,
  options: ClientMessageGuardOptions = {}
): Promise<NostrWSMessage | null> {
  if (stateFor(socket).closed) return null;

  let message: unknown;
  try {
    message = JSON.parse(raw);
  } catch {
    reply(socket, ['NOTICE', 'invalid: message is not JSON'], options);
    return null;
  }

  const type = Array.isArray(message) ? message[0] : undefined;
  const shapeOk =
    typeof type === 'string' &&
    CLIENT_TYPES.has(type) &&
    validateMessage(message as NostrWSMessage) &&
    // client EVENT is ["EVENT", <event>]; client AUTH carries a signed event
    !(type === 'EVENT' && (message as unknown[]).length !== 2) &&
    !(type === 'AUTH' && typeof (message as unknown[])[1] !== 'object');
  if (!shapeOk) {
    reply(socket, ['NOTICE', 'invalid: malformed message'], options);
    return null;
  }
  const frame = message as unknown[];

  if ((type === 'EVENT' || type === 'AUTH') && options.verifyEvents !== false) {
    if (!(await verifyEvent(frame[1]))) {
      reply(socket, ['OK', (frame[1] as { id: string }).id, false, 'invalid: bad event id or signature'], options);
      recordVerificationFailure(socket, options);
      return null;
    }
  }

  if (type === 'REQ') {
    const subId = frame[1] as string;
    const max = options.maxSubscriptionsPerClient ?? DEFAULT_MAX_SUBSCRIPTIONS_PER_CLIENT;
    if (!socket.subscriptions.has(subId) && socket.subscriptions.size >= max) {
      reply(socket, ['CLOSED', subId, `error: too many subscriptions (max ${max})`], options);
      return null;
    }
    socket.subscriptions.add(subId);
  } else if (type === 'CLOSE') {
    socket.subscriptions.delete(frame[1] as string);
  }

  return frame as NostrWSMessage;
}

export interface ClientFrameQueueOptions {
  /** Maximum frames waiting for one client (default 1000); overflow closes it with 1008. */
  maxPendingPerClient?: number;
  /** A handler that takes longer than this (ms) is abandoned for that frame (default 30000). */
  handlerTimeoutMs?: number;
  /** Called when a handler times out. */
  onTimeout?: (error: Error) => void;
  /** Frames wait for this (up to handlerTimeoutMs) before processing starts (e.g. the onConnection hook). */
  ready?: Promise<unknown>;
  /**
   * Called when `ready` rejects. Not called if the wait already timed out
   * (that was reported through onTimeout), so a failure is reported once.
   */
  onReadyError?: (error: unknown) => void;
}

/** Accepts the next frame; `dispose()` cancels the pending ready timer (call on close and on server stop). */
export type ClientFrameQueue = ((raw: string) => void) & { dispose(): void };

const yieldToEventLoop = () => new Promise<void>(resolve => setImmediate(resolve));

/**
 * Process one client's frames strictly in arrival order (verification is
 * async), yielding to the event loop between frames, with a bound on how many
 * may wait (overflow closes the client with 1008) and a per-frame handler
 * timeout. Returns a function that accepts the next frame.
 */
export function createClientFrameQueue(
  socket: GuardSocket,
  handle: (raw: string) => Promise<void>,
  options: ClientFrameQueueOptions = {}
): ClientFrameQueue {
  const maxPending = options.maxPendingPerClient ?? DEFAULT_MAX_PENDING_PER_CLIENT;
  const timeoutMs = options.handlerTimeoutMs ?? DEFAULT_HANDLER_TIMEOUT_MS;
  let pending = 0;

  // The onConnection wait gets the same budget as a handler: if it does not
  // settle in time it is reported and frames are processed anyway.
  let readyTimer: ReturnType<typeof setTimeout> | undefined;
  let settleReadyTimeout: ((outcome: 'timeout' | 'disposed') => void) | undefined;
  let readyTimedOut = false;
  const readyTimeout = new Promise<'timeout' | 'disposed'>(resolve => {
    settleReadyTimeout = resolve;
    readyTimer = setTimeout(() => resolve('timeout'), timeoutMs);
  });
  let chain: Promise<void> = Promise.race([
    (options.ready ?? Promise.resolve()).then(
      () => 'done' as const,
      error => {
        // A rejection after the timeout was already reported is dropped.
        if (!readyTimedOut) options.onReadyError?.(error);
        return 'done' as const;
      }
    ),
    readyTimeout,
  ]).then(outcome => {
    clearTimeout(readyTimer);
    if (outcome === 'timeout') {
      readyTimedOut = true;
      options.onTimeout?.(new Error(`onConnection timed out after ${timeoutMs} ms`));
    }
  });

  const runWithTimeout = async (raw: string): Promise<void> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<'timeout'>(resolve => {
      timer = setTimeout(() => resolve('timeout'), timeoutMs);
    });
    try {
      const outcome = await Promise.race([handle(raw).then(() => 'done' as const), timeout]);
      if (outcome === 'timeout') {
        options.onTimeout?.(new Error(`Message handler timed out after ${timeoutMs} ms`));
      }
    } finally {
      clearTimeout(timer);
    }
  };

  const enqueue = (raw: string) => {
    if (isClientClosed(socket)) return;
    if (pending >= maxPending) {
      closeClient(socket, 'too many pending messages');
      return;
    }
    pending++;
    chain = chain
      .then(async () => {
        if (isClientClosed(socket)) return;
        await runWithTimeout(raw);
        await yieldToEventLoop(); // let other clients' I/O run between frames
      })
      .catch(() => {})
      .finally(() => {
        pending--;
      });
  };
  return Object.assign(enqueue, {
    dispose(): void {
      clearTimeout(readyTimer);
      settleReadyTimeout?.('disposed');
    },
  });
}
