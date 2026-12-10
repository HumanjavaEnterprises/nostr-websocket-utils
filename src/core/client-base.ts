/**
 * @file Platform-neutral Nostr relay client
 * @module core/client-base
 *
 * Talks to relays through a WHATWG-style WebSocket (browser global, Node 22+
 * global, or the `ws` package). It never imports Node modules and never reads
 * `process`, so the browser entry can use it directly.
 */

import type { NostrWSMessage } from '../types/messages.js';
import { ConnectionState } from '../types/messages.js';
import type {
  NostrWSClientOptions,
  WebSocketConstructor,
  WebSocketLike,
} from '../types/websocket.js';
import { MessageQueue } from './queue.js';
import { parseRelayMessage } from './relay-message.js';
import type { RelayMessage } from './relay-message.js';
import { verifyEvent } from './verify.js';
import { createLogger } from '../utils/logger.js';
import type { Logger } from '../utils/logger.js';

const DEFAULT_CONNECTION_TIMEOUT = 5000;
const DEFAULT_RETRY_DELAY = 1000;
const DEFAULT_MAX_MESSAGE_BYTES = 512 * 1024;
const DEFAULT_MAX_PENDING = 1000;
const DEFAULT_STABLE_CONNECTION_MS = 5000;
const MAX_RECONNECT_DELAY = 30000;
/** Yield to the event loop after this many inbound frames in one drain. */
const FRAMES_PER_TICK = 50;
const OPEN = 1;

function isLocalHost(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  } catch {
    return false;
  }
}

function toError(value: unknown, fallback: string): Error {
  if (value instanceof Error) return value;
  const inner = (value as { error?: unknown } | null)?.error;
  if (inner instanceof Error) return inner;
  const message = (value as { message?: unknown } | null)?.message;
  return new Error(typeof message === 'string' && message ? message : fallback);
}

/** UTF-8 byte length of a string, without allocating for the common case. */
function exceedsBytes(text: string, max: number): boolean {
  if (text.length > max) return true; // every UTF-16 unit is >= 1 byte
  if (text.length * 3 <= max) return false; // every UTF-16 unit is <= 3 bytes
  return new TextEncoder().encode(text).byteLength > max;
}

interface InboundFrame {
  ws: WebSocketLike;
  raw: string;
  message: RelayMessage;
}

/**
 * NostrWSClient handles WebSocket connections to Nostr relays: failover across
 * relay URLs, bounded reconnects, a bounded outbound queue, and strict
 * validation (plus signature verification) of every inbound frame.
 */
export class NostrWSClient {
  protected readonly relayUrls: string[];
  protected readonly options: NostrWSClientOptions;
  private readonly logger: Logger;
  private readonly queue: MessageQueue;
  private ws: WebSocketLike | null = null;
  private connectionState: ConnectionState = ConnectionState.DISCONNECTED;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private stableTimer: ReturnType<typeof setTimeout> | null = null;
  /** Bumped by disconnect(); callbacks from an older generation are ignored. */
  private generation = 0;
  private pendingConnect: Promise<void> | null = null;
  /** Aborts the socket currently being opened (set while a connect attempt is in flight). */
  private abortConnecting: (() => void) | null = null;
  private readonly inbox: InboundFrame[] = [];
  private draining = false;
  private backlogOverflowed = false;
  private droppedInBurst = 0;
  /** Subscription ids opened by REQ through this client. */
  private readonly subscriptions = new Set<string>();
  /** Ids of COUNT requests sent through this client and not yet answered. */
  private readonly countRequests = new Set<string>();

  /**
   * @param relayUrls One relay URL or a list of relay URLs (tried in order, with failover)
   * @param options Client options
   */
  constructor(relayUrls: string | string[], options: NostrWSClientOptions = {}) {
    const urls = typeof relayUrls === 'string' ? [relayUrls] : Array.isArray(relayUrls) ? [...relayUrls] : [];
    if (urls.length === 0 || urls.some(u => typeof u !== 'string' || u.length === 0)) {
      throw new TypeError('NostrWSClient: relayUrls must be a non-empty string or array of strings');
    }
    this.relayUrls = urls;
    this.options = options;
    this.logger = options.logger ?? createLogger('NostrWSClient');
    this.queue = new MessageQueue(
      (message: NostrWSMessage) => {
        const ws = this.ws;
        if (!ws || this.connectionState !== ConnectionState.CONNECTED || ws.readyState !== OPEN) {
          throw new Error('Not connected to relay');
        }
        ws.send(JSON.stringify(message));
      },
      {
        maxSize: options.queueSize,
        maxRetries: options.maxRetries,
        retryDelay: options.queueRetryDelay,
        staleTimeout: options.staleTimeout,
        paused: true,
        logger: this.logger,
        onDrop: (message, reason) => {
          this.untrack(message);
          this.reportError(new Error(`Queued ${String(message[0])} message dropped: ${reason}`));
        },
      }
    );
  }

  /** Largest inbound frame accepted, in bytes. */
  protected get maxMessageBytes(): number {
    return this.options.maxMessageBytes ?? DEFAULT_MAX_MESSAGE_BYTES;
  }

  /**
   * Resolve the WebSocket implementation. Subclasses (the Node entry) override
   * this to default to the `ws` package.
   */
  protected getWebSocketImpl(): WebSocketConstructor {
    if (this.options.WebSocket) return this.options.WebSocket;
    const impl = (globalThis as { WebSocket?: WebSocketConstructor }).WebSocket;
    if (!impl) {
      throw new Error('No WebSocket implementation available: pass options.WebSocket');
    }
    return impl;
  }

  /** Report an error to `onError`; a throwing or rejecting `onError` is only logged. */
  private reportError(error: Error): void {
    const handler = this.options.onError;
    if (!handler) return;
    try {
      const result = handler(error) as unknown;
      if (result && typeof (result as Promise<unknown>).then === 'function') {
        (result as Promise<unknown>).then(undefined, (e: unknown) => {
          this.logger.error({ error: e }, 'onError handler rejected');
        });
      }
    } catch (e) {
      this.logger.error({ error: e }, 'onError handler threw');
    }
  }

  /** Call a user callback; sync throws and async rejections go to `onError`. */
  private invoke<A extends unknown[]>(
    name: string,
    callback: ((...args: A) => unknown) | undefined,
    ...args: A
  ): void {
    if (!callback) return;
    try {
      const result = callback(...args);
      if (result && typeof (result as Promise<unknown>).then === 'function') {
        (result as Promise<unknown>).then(undefined, (e: unknown) => {
          this.reportError(toError(e, `${name} handler rejected`));
        });
      }
    } catch (e) {
      this.reportError(toError(e, `${name} handler threw`));
    }
  }

  private setState(state: ConnectionState): void {
    if (this.connectionState === state) return;
    this.connectionState = state;
    this.invoke('onStateChange', this.options.onStateChange, state);
  }

  /**
   * Connect to the first reachable relay. Resolves once connected; rejects if
   * every relay failed (a reconnect is then scheduled if `retryAttempts` allows).
   */
  connect(): Promise<void> {
    if (this.connectionState === ConnectionState.CONNECTED) {
      return Promise.resolve();
    }
    if (this.pendingConnect) {
      return this.pendingConnect;
    }
    this.clearReconnectTimer();
    if (
      this.connectionState === ConnectionState.DISCONNECTED ||
      this.connectionState === ConnectionState.FAILED
    ) {
      // A caller-initiated connect starts a fresh reconnect budget.
      this.reconnectAttempts = 0;
    }
    const generation = this.generation;
    const pending: Promise<void> = this.connectAny(generation).finally(() => {
      if (this.pendingConnect === pending) this.pendingConnect = null;
    });
    this.pendingConnect = pending;
    return pending;
  }

  private async connectAny(generation: number): Promise<void> {
    this.setState(ConnectionState.CONNECTING);

    // Failover: try each relay URL in turn (rotating the starting index on
    // reconnect attempts so a persistently-down first relay doesn't block B/C).
    const count = this.relayUrls.length;
    const start = this.reconnectAttempts % count;
    let lastError: unknown;

    for (let i = 0; i < count; i++) {
      if (generation !== this.generation) break;
      const url = this.relayUrls[(start + i) % count];
      try {
        await this.connectTo(url, generation);
        return;
      } catch (error) {
        lastError = error;
        this.logger.warn({ url, error }, 'Relay connection attempt failed');
      }
    }

    if (generation !== this.generation) {
      throw new Error('Connection aborted by disconnect()');
    }

    this.logger.error({ error: lastError }, 'Failed to connect to any relay');
    this.scheduleReconnect();
    throw lastError instanceof Error ? lastError : new Error('Failed to connect to any relay');
  }

  /**
   * Attempt a connection to a single relay URL. Only after `open` does the
   * socket's `close` drive reconnection; a socket that times out (or is
   * aborted by disconnect()) is closed and all its later events are ignored.
   */
  private connectTo(url: string, generation: number): Promise<void> {
    if (url.startsWith('ws://') && !isLocalHost(url)) {
      this.logger.warn({ url }, 'Connecting over plaintext ws:// — messages are not encrypted');
    }

    const Impl = this.getWebSocketImpl();

    return new Promise<void>((resolve, reject) => {
      let settled = false;
      let opened = false;
      let ws: WebSocketLike;

      const abandon = (): void => {
        try {
          ws.close();
        } catch {
          // ignore: closing a socket that never opened may throw in some implementations
        }
      };

      const fail = (error: Error): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (this.abortConnecting === abort) this.abortConnecting = null;
        abandon();
        reject(error);
      };
      const abort = (): void => fail(new Error('Connection aborted by disconnect()'));

      try {
        ws = new Impl(url);
      } catch (error) {
        reject(toError(error, 'Failed to create WebSocket'));
        return;
      }

      const timer = setTimeout(() => {
        fail(new Error('Connection timeout'));
      }, this.options.connectionTimeout ?? DEFAULT_CONNECTION_TIMEOUT);
      this.abortConnecting = abort;

      ws.addEventListener('open', () => {
        if (settled || generation !== this.generation) {
          // Timed out, failed, or disconnect() was called meanwhile.
          fail(new Error('Connection aborted'));
          abandon();
          return;
        }
        settled = true;
        opened = true;
        clearTimeout(timer);
        if (this.abortConnecting === abort) this.abortConnecting = null;
        this.ws = ws;
        this.startStableTimer(ws);
        this.setState(ConnectionState.CONNECTED);
        this.logger.info({ url }, 'Connected to relay');
        this.queue.resume();
        resolve();
      });

      ws.addEventListener('error', (event: unknown) => {
        const error = toError(event, `WebSocket error (${url})`);
        if (!opened) {
          fail(error);
          return;
        }
        if (this.ws !== ws) return;
        this.logger.error({ error, url }, 'WebSocket error');
        this.reportError(error);
      });

      ws.addEventListener('close', () => {
        if (!opened) {
          fail(new Error('Connection closed before it opened'));
          return;
        }
        if (this.ws !== ws) return; // stale or intentionally closed socket
        this.handleUnexpectedClose();
      });

      ws.addEventListener('message', (event: { data?: unknown }) => {
        if (this.ws !== ws) return;
        this.handleMessage(ws, event?.data);
      });
    });
  }

  /**
   * The reconnect budget is restored only once a connection proves stable:
   * it stays open for `stableConnectionMs` (valid frames do not count: a hostile relay can send them).
   */
  private startStableTimer(ws: WebSocketLike): void {
    this.clearStableTimer();
    this.stableTimer = setTimeout(() => {
      this.stableTimer = null;
      if (this.ws === ws) this.reconnectAttempts = 0;
    }, this.options.stableConnectionMs ?? DEFAULT_STABLE_CONNECTION_MS);
  }

  private clearStableTimer(): void {
    if (this.stableTimer) {
      clearTimeout(this.stableTimer);
      this.stableTimer = null;
    }
  }

  /**
   * Disconnect from the relay. The client stays disconnected (no automatic
   * reconnect) until `connect()` is called again. Queued messages, pending
   * inbound frames and tracked subscriptions are dropped; a connection
   * attempt in flight is aborted immediately.
   */
  async disconnect(): Promise<void> {
    this.generation++;
    this.pendingConnect = null;
    this.clearReconnectTimer();
    this.clearStableTimer();
    this.abortConnecting?.();
    this.abortConnecting = null;
    this.inbox.length = 0;
    this.subscriptions.clear();
    this.countRequests.clear();

    const ws = this.ws;
    this.ws = null; // detach first so its close event is ignored
    if (ws) {
      try {
        ws.close(1000, 'client disconnect');
      } catch (error) {
        this.logger.debug({ error }, 'Error while closing socket');
      }
    }

    this.queue.pause();
    this.queue.clear('client disconnected');

    if (this.connectionState !== ConnectionState.DISCONNECTED) {
      this.setState(ConnectionState.DISCONNECTED);
      this.logger.info('Disconnected from relay');
    }
  }

  /**
   * Queue a message for the relay. Messages are buffered while CONNECTING or
   * RECONNECTING and flushed when the socket opens. Throws when the client is
   * DISCONNECTED or FAILED, or when the queue is full.
   * `REQ` / `COUNT` ids sent here are tracked so that relay frames for other
   * ids can be dropped (see `allowUnknownSubscriptions`); `CLOSE` untracks.
   */
  async sendMessage(message: NostrWSMessage): Promise<void> {
    if (
      this.connectionState === ConnectionState.DISCONNECTED ||
      this.connectionState === ConnectionState.FAILED
    ) {
      throw new Error('Not connected to relay');
    }

    // Track ids synchronously, before the await, so a disconnect() racing this
    // call clears them; untrack again if the message never gets queued.
    const [type, id] = message as unknown[];
    let added: Set<string> | null = null;
    if (typeof id === 'string') {
      if (type === 'REQ' && !this.subscriptions.has(id)) added = this.subscriptions;
      else if (type === 'COUNT' && !this.countRequests.has(id)) added = this.countRequests;
      else if (type === 'CLOSE') this.subscriptions.delete(id);
      added?.add(id);
    }

    try {
      await this.queue.enqueue(message);
    } catch (error) {
      if (added && typeof id === 'string') added.delete(id);
      throw error;
    }
  }

  /** Forget the id of a REQ / COUNT that will never reach the relay. */
  private untrack(message: NostrWSMessage): void {
    const [type, id] = message as unknown[];
    if (typeof id !== 'string') return;
    if (type === 'REQ') this.subscriptions.delete(id);
    else if (type === 'COUNT') this.countRequests.delete(id);
  }

  /** Number of messages waiting in the outbound queue. */
  getQueueSize(): number {
    return this.queue.getSize();
  }

  /** Subscription ids currently tracked as open (REQ sent, no CLOSE / CLOSED yet). */
  getSubscriptions(): string[] {
    return [...this.subscriptions];
  }

  private reject(raw: unknown, reason: string): void {
    this.logger.debug({ reason }, 'Dropped invalid relay frame');
    this.invoke('onInvalidMessage', this.options.onInvalidMessage, raw, reason);
  }

  private handleMessage(ws: WebSocketLike, data: unknown): void {
    if (typeof data !== 'string') {
      this.reject(data, 'frame is not text');
      return;
    }
    if (exceedsBytes(data, this.maxMessageBytes)) {
      this.reject(data, `frame exceeds maxMessageBytes (${this.maxMessageBytes})`);
      return;
    }
    const result = parseRelayMessage(data);
    if (!result.ok) {
      this.reject(data, result.reason);
      return;
    }

    const max = this.options.maxPendingVerifications ?? DEFAULT_MAX_PENDING;
    if (this.inbox.length >= max) {
      this.droppedInBurst++;
      if (!this.backlogOverflowed) {
        this.backlogOverflowed = true;
        this.logger.warn({ max }, 'Inbound backlog full, dropping frames');
        this.reportError(new Error(`Inbound backlog full (${max} frames): dropping frames`));
      }
      return;
    }
    this.inbox.push({ ws, raw: data, message: result.message });
    if (!this.draining) void this.drainInbox();
  }

  /** Verify and deliver inbound frames in arrival order, yielding to the event loop regularly. */
  private async drainInbox(): Promise<void> {
    this.draining = true;
    let sinceYield = 0;
    try {
      while (this.inbox.length > 0) {
        const frame = this.inbox.shift()!;
        if (frame.ws !== this.ws) continue; // socket replaced or disconnected
        await this.deliver(frame);
        if (++sinceYield >= FRAMES_PER_TICK) {
          sinceYield = 0;
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
    } finally {
      this.draining = false;
      if (this.backlogOverflowed) {
        this.logger.warn({ dropped: this.droppedInBurst }, 'Inbound backlog drained');
        this.backlogOverflowed = false;
        this.droppedInBurst = 0;
      }
    }
  }

  private async deliver({ ws, raw, message }: InboundFrame): Promise<void> {
    const type = message[0];
    if (!this.options.allowUnknownSubscriptions) {
      if ((type === 'EVENT' || type === 'EOSE' || type === 'CLOSED') && !this.subscriptions.has(message[1])) {
        this.reject(raw, 'unknown subscription id');
        return;
      }
      if (type === 'COUNT' && !this.countRequests.has(message[1])) {
        this.reject(raw, 'unknown COUNT request id');
        return;
      }
    }

    if (type === 'EVENT' && this.options.verifyEvents !== false) {
      const ok = await verifyEvent(message[2]);
      if (this.ws !== ws) return;
      if (!ok) {
        this.reject(raw, 'EVENT id or signature does not verify');
        return;
      }
    }

    if (type === 'CLOSED') this.subscriptions.delete(message[1]);
    if (type === 'COUNT') this.countRequests.delete(message[1]);

    this.invoke('onMessage', this.options.onMessage, message);
  }

  private handleUnexpectedClose(): void {
    this.ws = null;
    // The relay forgot every subscription with the connection. Keep only ids
    // whose REQ / COUNT is still queued (it will be sent after reconnecting).
    const queuedReq = new Set<string>();
    const queuedCount = new Set<string>();
    for (const [type, id] of this.queue.getMessages() as unknown[][]) {
      if (typeof id !== 'string') continue;
      if (type === 'REQ') queuedReq.add(id);
      else if (type === 'COUNT') queuedCount.add(id);
    }
    for (const id of [...this.subscriptions]) if (!queuedReq.has(id)) this.subscriptions.delete(id);
    for (const id of [...this.countRequests]) if (!queuedCount.has(id)) this.countRequests.delete(id);
    this.clearStableTimer();
    this.inbox.length = 0;
    this.queue.pause();
    this.logger.warn('Relay connection closed');
    this.scheduleReconnect();
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  /** Schedule exactly one reconnect, or move to FAILED when attempts are exhausted. */
  private scheduleReconnect(): void {
    this.clearReconnectTimer();
    const maxAttempts = this.options.retryAttempts ?? 0;

    if (this.reconnectAttempts < maxAttempts) {
      this.reconnectAttempts++;
      this.setState(ConnectionState.RECONNECTING);

      // retryDelay, 2x, 4x, ... capped at 30 s, plus up to 10% jitter.
      const baseDelay = this.options.retryDelay ?? DEFAULT_RETRY_DELAY;
      const delay = Math.min(baseDelay * Math.pow(2, this.reconnectAttempts - 1), MAX_RECONNECT_DELAY);
      const totalDelay = delay + delay * 0.1 * Math.random();
      const generation = this.generation;

      this.logger.info(
        { attempt: this.reconnectAttempts, maxAttempts, delay: Math.round(totalDelay) },
        'Scheduling reconnect'
      );

      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        if (generation !== this.generation) return;
        this.connect().catch(error => {
          this.logger.debug({ error }, 'Reconnection attempt failed');
        });
      }, totalDelay);
      return;
    }

    this.setState(ConnectionState.FAILED);
    this.logger.warn('Giving up: reconnection attempts exhausted');
    this.queue.pause();
    this.queue.clear('client failed');
  }

  /**
   * Get the current connection state
   */
  getConnectionState(): ConnectionState {
    return this.connectionState;
  }
}
