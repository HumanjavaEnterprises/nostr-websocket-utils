/**
 * @file RelayConnection: one Nostr relay over the platform WebSocket.
 * Reconnect with backoff and full jitter, subscriptions restored after every
 * reconnect, stall watchdog, pause/resume, bounded send queue, and NIP-01
 * publish results.
 * @module relay/connection
 */

import { Emitter } from './emitter.js';
import {
  ConnectionClosedError,
  PublishTimeoutError,
  QueueOverflowError,
  type Filter,
  type PublishResult,
  type ReconnectOptions,
  type RelayEvent,
  type RelayState,
  type SocketFactory,
  type SocketLike,
  type SubscribeHandlers,
  type SubscribeOptions,
  type SubscriptionHandle
} from './types.js';
import { validateMessage } from '../nips/nip-01.js';
import type { NostrWSMessage } from '../types/messages.js';
import type { Logger } from '../types/logger.js';
import { silentLogger } from '../utils/logger.js';

const OPEN = 1;
const utf8 = new TextEncoder();

type Timer = ReturnType<typeof setTimeout>;

export interface RelayConnectionOptions {
  /** Socket constructor. Defaults to the platform `WebSocket`. */
  socketFactory?: SocketFactory;
  /** Logger (pino-compatible). Defaults to silent. */
  logger?: Logger;
  /** Reconnect policy, or `false` to never reconnect automatically. */
  reconnect?: ReconnectOptions | false;
  /** Give up on a socket that has not opened after this many ms. Default 10000. */
  connectTimeoutMs?: number;
  /**
   * While at least one subscription is active, reconnect if nothing arrives
   * from the relay for this many ms. Default 60000; 0 disables.
   */
  stallTimeoutMs?: number;
  /** Reject a publish with no OK after this many ms (queue time included). Default 10000. */
  publishTimeoutMs?: number;
  /** Maximum frames held while disconnected. Default 100. */
  maxQueue?: number;
  /** Drop inbound frames larger than this many bytes (UTF-8). Default 524288 (512 KiB). */
  maxMessageBytes?: number;
}

export type RelayConnectionEvents = {
  state: (state: RelayState, prev: RelayState) => void;
  notice: (message: string) => void;
  /** NIP-42 challenge. Answer with `sendRaw(["AUTH", signedEvent])`. */
  auth: (challenge: string) => void;
  /** The watchdog saw no traffic in time; a reconnect follows. */
  stall: () => void;
  error: (error: Error) => void;
  /** Every valid frame received, with its raw text. */
  message: (frame: NostrWSMessage, raw: string) => void;
};

interface Sub {
  filters: Filter[];
  handlers: SubscribeHandlers;
  eosed: boolean;
}

interface Pending {
  promise: Promise<PublishResult>;
  resolve: (r: PublishResult) => void;
  reject: (e: Error) => void;
  timer: Timer;
  frame: string;
}

interface Queued {
  data: string;
  eventId?: string;
}

let subCounter = 0;
const subPrefix = Math.random().toString(36).slice(2, 8);

function defaultSocketFactory(url: string): SocketLike {
  const WS = (globalThis as { WebSocket?: new (url: string) => SocketLike }).WebSocket;
  if (!WS) {
    throw new Error('No global WebSocket in this runtime; pass socketFactory');
  }
  return new WS(url);
}

function toError(ev: unknown): Error {
  if (ev instanceof Error) return ev;
  const inner = (ev as { error?: unknown; message?: unknown } | null) ?? {};
  if (inner.error instanceof Error) return inner.error;
  return new Error(typeof inner.message === 'string' ? inner.message : 'WebSocket error');
}

export class RelayConnection extends Emitter<RelayConnectionEvents> {
  readonly url: string;

  private ws: SocketLike | null = null;
  private _state: RelayState = 'idle';
  private attempts = 0;
  private reconnectTimer: Timer | null = null;
  private watchdogTimer: Timer | null = null;
  private connectTimer: Timer | null = null;
  private waiters: Array<{ resolve: () => void; reject: (e: Error) => void }> = [];

  private readonly subs = new Map<string, Sub>();
  private readonly pending = new Map<string, Pending>();
  private readonly queue: Queued[] = [];

  private readonly factory: SocketFactory;
  private readonly log: Logger;
  private readonly reconnectOpts: Required<ReconnectOptions> | null;
  private readonly connectTimeoutMs: number;
  private readonly stallTimeoutMs: number;
  private readonly publishTimeoutMs: number;
  private readonly maxQueue: number;
  private readonly maxMessageBytes: number;
  /** When the current socket opened (ms epoch), or 0. */
  private openedAt = 0;

  constructor(url: string, options: RelayConnectionOptions = {}) {
    super();
    this.url = url;
    this.factory = options.socketFactory ?? defaultSocketFactory;
    this.log = options.logger ?? silentLogger;
    this.reconnectOpts =
      options.reconnect === false
        ? null
        : {
            initialMs: options.reconnect?.initialMs ?? 500,
            maxMs: options.reconnect?.maxMs ?? 30_000,
            maxAttempts: options.reconnect?.maxAttempts ?? Infinity,
            stableMs: options.reconnect?.stableMs ?? 5000
          };
    this.connectTimeoutMs = options.connectTimeoutMs ?? 10_000;
    this.stallTimeoutMs = options.stallTimeoutMs ?? 60_000;
    this.publishTimeoutMs = options.publishTimeoutMs ?? 10_000;
    this.maxQueue = Math.max(1, options.maxQueue ?? 100);
    this.maxMessageBytes = options.maxMessageBytes ?? 512 * 1024;
  }

  /** Current connection state. */
  get state(): RelayState {
    return this._state;
  }

  /** Number of active subscriptions. */
  get subscriptionCount(): number {
    return this.subs.size;
  }

  /** Number of frames waiting for the socket to open. */
  get queueSize(): number {
    return this.queue.length;
  }

  /**
   * Open the connection. Resolves when the socket is open; rejects if this
   * attempt fails (automatic reconnect, if enabled, keeps trying).
   */
  connect(): Promise<void> {
    if (this._state === 'closed') return Promise.reject(new ConnectionClosedError());
    if (this._state === 'open') return Promise.resolve();
    const p = new Promise<void>((resolve, reject) => this.waiters.push({ resolve, reject }));
    if (this._state === 'paused' || this._state === 'failed' || this._state === 'idle') {
      this.attempts = 0;
      this.openSocket();
    } else if (this._state === 'reconnecting' && !this.ws) {
      this.openSocket();
    }
    return p;
  }

  /**
   * Subscribe with NIP-01 filters. The subscription is sent now if connected
   * and re-sent after every reconnect until closed.
   */
  subscribe(filters: Filter[], handlers: SubscribeHandlers, opts: SubscribeOptions = {}): SubscriptionHandle {
    if (this._state === 'closed') throw new ConnectionClosedError();
    const id = opts.id ?? `${subPrefix}${(++subCounter).toString(36)}`;
    this.subs.set(id, { filters, handlers, eosed: false });
    if (this.isOpen()) {
      this.rawSend(JSON.stringify(['REQ', id, ...filters]));
    }
    this.ensureConnecting();
    this.armWatchdog();
    return {
      id,
      close: () => this.unsubscribe(id)
    };
  }

  /**
   * Publish a signed event. Resolves with the relay's OK result
   * (`accepted: false` is a normal result, not an error). Rejects on timeout,
   * queue overflow, or close.
   */
  publish(event: RelayEvent): Promise<PublishResult> {
    if (this._state === 'closed') return Promise.reject(new ConnectionClosedError());
    const existing = this.pending.get(event.id);
    if (existing) return existing.promise;

    let resolve!: (r: PublishResult) => void;
    let reject!: (e: Error) => void;
    const promise = new Promise<PublishResult>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    const timer = setTimeout(() => this.failPublish(event.id, new PublishTimeoutError()), this.publishTimeoutMs);
    const frame = JSON.stringify(['EVENT', event]);
    this.pending.set(event.id, { promise, resolve, reject, timer, frame });
    this.enqueueOrSend(frame, event.id);
    this.ensureConnecting();
    return promise;
  }

  /** Send any frame (e.g. AUTH). Queued while disconnected. */
  sendRaw(frame: NostrWSMessage | unknown[]): void {
    if (this._state === 'closed') throw new ConnectionClosedError();
    this.enqueueOrSend(JSON.stringify(frame));
    this.ensureConnecting();
  }

  /**
   * Close the socket on purpose (e.g. app going to background). Subscriptions
   * and the queue are kept; nothing reconnects until `resume()`.
   */
  pause(): void {
    if (this._state === 'closed' || this._state === 'paused') return;
    this.clearTimers();
    this.dropSocket();
    this.rejectWaiters(new ConnectionClosedError('Relay connection paused'));
    this.setState('paused');
  }

  /** Reconnect now after `pause()` (or a failure), restoring subscriptions. */
  resume(): void {
    if (this._state !== 'paused' && this._state !== 'failed') return;
    this.attempts = 0;
    this.openSocket();
  }

  /** Close for good: ends subscriptions, rejects pending publishes. */
  close(): void {
    if (this._state === 'closed') return;
    if (this.isOpen()) {
      for (const id of this.subs.keys()) this.rawSend(JSON.stringify(['CLOSE', id]));
    }
    this.clearTimers();
    this.dropSocket();
    this.subs.clear();
    this.queue.length = 0;
    this.rejectAllPending(new ConnectionClosedError());
    this.rejectWaiters(new ConnectionClosedError());
    this.setState('closed');
    this.removeAllListeners();
  }

  // ─── internals ───────────────────────────────────────────────────────────

  private isOpen(): boolean {
    return this._state === 'open' && !!this.ws && this.ws.readyState === OPEN;
  }

  private setState(next: RelayState): void {
    const prev = this._state;
    if (prev === next) return;
    this._state = next;
    this.log.debug({ url: this.url, state: next, prev }, 'relay state');
    this.emit('state', next, prev);
  }

  private ensureConnecting(): void {
    if (this._state === 'idle') {
      this.openSocket();
    }
  }

  private openSocket(): void {
    this.clearTimers();
    this.dropSocket();
    this.openedAt = 0;
    this.setState(this.attempts > 0 ? 'reconnecting' : 'connecting');

    let ws: SocketLike;
    try {
      ws = this.factory(this.url);
    } catch (e) {
      this.emit('error', toError(e));
      this.onSocketGone();
      return;
    }
    this.ws = ws;

    this.connectTimer = setTimeout(() => {
      if (this.ws === ws && ws.readyState !== OPEN) {
        this.log.warn({ url: this.url }, 'relay connect timeout');
        this.dropSocket();
        this.onSocketGone();
      }
    }, this.connectTimeoutMs);

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.clearConnectTimer();
      this.openedAt = Date.now();
      this.setState('open');
      for (const [id, sub] of this.subs) {
        this.rawSend(JSON.stringify(['REQ', id, ...sub.filters]));
      }
      // Publishes sent on an earlier socket but never acknowledged.
      const queuedIds = new Set(this.queue.map((q) => q.eventId));
      for (const [id, p] of this.pending) {
        if (!queuedIds.has(id)) this.rawSend(p.frame);
      }
      const queued = this.queue.splice(0);
      for (const q of queued) this.rawSend(q.data);
      this.armWatchdog();
      const waiters = this.waiters.splice(0);
      for (const w of waiters) w.resolve();
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      this.armWatchdog();
      this.handleFrame(ev.data);
    };
    ws.onerror = (ev) => {
      if (this.ws !== ws) return;
      this.emit('error', toError(ev));
    };
    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      this.log.info({ url: this.url, code: ev?.code }, 'relay socket closed');
      this.ws = null;
      this.onSocketGone();
    };
  }

  private onSocketGone(): void {
    this.clearConnectTimer();
    this.clearWatchdog();
    this.rejectWaiters(new Error(`Could not connect to ${this.url}`));
    if (this._state === 'paused' || this._state === 'closed') return;

    const r = this.reconnectOpts;
    // Restore the budget only after the socket stayed up for stableMs, so a
    // relay that accepts (maybe sends a NOTICE) and then drops still runs out.
    if (r && this.openedAt && Date.now() - this.openedAt >= r.stableMs) this.attempts = 0;
    this.openedAt = 0;
    if (!r || this.attempts >= r.maxAttempts) {
      this.queue.length = 0;
      this.rejectAllPending(new ConnectionClosedError('Relay connection failed'));
      this.setState('failed');
      return;
    }
    const ceiling = Math.min(r.maxMs, r.initialMs * 2 ** this.attempts);
    const delay = Math.floor(Math.random() * ceiling);
    this.attempts++;
    this.setState('reconnecting');
    this.log.info({ url: this.url, attempt: this.attempts, delay }, 'relay reconnect scheduled');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  private handleFrame(data: unknown): void {
    const raw = typeof data === 'string' ? data : String(data);
    // A UTF-8 byte is at least one UTF-16 unit, so only measure when it could matter.
    if (raw.length > this.maxMessageBytes || (raw.length * 3 > this.maxMessageBytes && utf8.encode(raw).length > this.maxMessageBytes)) {
      this.log.warn({ url: this.url, length: raw.length }, 'dropped oversize frame');
      return;
    }
    let frame: unknown;
    try {
      frame = JSON.parse(raw);
    } catch {
      this.log.warn({ url: this.url }, 'dropped non-JSON frame');
      return;
    }
    if (!validateMessage(frame as NostrWSMessage)) {
      this.log.warn({ url: this.url }, 'dropped malformed frame');
      return;
    }
    const msg = frame as NostrWSMessage;
    this.emit('message', msg, raw);

    switch (msg[0]) {
      case 'EVENT': {
        if (msg.length < 3) return;
        const sub = this.subs.get(msg[1] as string);
        if (sub) sub.handlers.onEvent(msg[2] as RelayEvent, this.url);
        return;
      }
      case 'EOSE': {
        const sub = this.subs.get(msg[1] as string);
        if (sub && !sub.eosed) {
          sub.eosed = true;
          sub.handlers.onEose?.();
        }
        return;
      }
      case 'OK': {
        const p = this.pending.get(msg[1] as string);
        if (!p) return;
        clearTimeout(p.timer);
        this.pending.delete(msg[1] as string);
        p.resolve({ accepted: msg[2] as boolean, message: (msg[3] as string | undefined) ?? '', relay: this.url });
        return;
      }
      case 'CLOSED': {
        const id = msg[1] as string;
        const sub = this.subs.get(id);
        if (!sub) return;
        this.subs.delete(id);
        if (this.subs.size === 0) this.clearWatchdog();
        sub.handlers.onClosed?.((msg[2] as string | undefined) ?? '', this.url);
        return;
      }
      case 'NOTICE':
        this.emit('notice', msg[1] as string);
        return;
      case 'AUTH':
        if (typeof msg[1] === 'string') this.emit('auth', msg[1]);
        return;
      default:
        return;
    }
  }

  private unsubscribe(id: string): void {
    if (!this.subs.delete(id)) return;
    if (this.isOpen()) this.rawSend(JSON.stringify(['CLOSE', id]));
    if (this.subs.size === 0) this.clearWatchdog();
  }

  private enqueueOrSend(data: string, eventId?: string): void {
    if (this.isOpen()) {
      this.rawSend(data);
      return;
    }
    this.queue.push({ data, eventId });
    while (this.queue.length > this.maxQueue) {
      const dropped = this.queue.shift();
      if (dropped?.eventId) this.failPublish(dropped.eventId, new QueueOverflowError());
    }
  }

  private rawSend(data: string): void {
    try {
      this.ws?.send(data);
    } catch (e) {
      this.emit('error', toError(e));
    }
  }

  private failPublish(id: string, error: Error): void {
    const p = this.pending.get(id);
    if (!p) return;
    clearTimeout(p.timer);
    this.pending.delete(id);
    const i = this.queue.findIndex((q) => q.eventId === id);
    if (i >= 0) this.queue.splice(i, 1);
    p.reject(error);
  }

  private rejectAllPending(error: Error): void {
    for (const id of [...this.pending.keys()]) this.failPublish(id, error);
  }

  private rejectWaiters(error: Error): void {
    const waiters = this.waiters.splice(0);
    for (const w of waiters) w.reject(error);
  }

  private armWatchdog(): void {
    this.clearWatchdog();
    if (this.stallTimeoutMs <= 0 || this.subs.size === 0 || !this.isOpen()) return;
    this.watchdogTimer = setTimeout(() => {
      this.watchdogTimer = null;
      this.log.warn({ url: this.url }, 'relay stalled; reconnecting');
      this.emit('stall');
      this.dropSocket();
      this.onSocketGone();
    }, this.stallTimeoutMs);
  }

  private clearWatchdog(): void {
    if (this.watchdogTimer) clearTimeout(this.watchdogTimer);
    this.watchdogTimer = null;
  }

  private clearConnectTimer(): void {
    if (this.connectTimer) clearTimeout(this.connectTimer);
    this.connectTimer = null;
  }

  private clearTimers(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.clearWatchdog();
    this.clearConnectTimer();
  }

  private dropSocket(): void {
    const ws = this.ws;
    if (!ws) return;
    this.ws = null;
    ws.onopen = null;
    ws.onmessage = null;
    ws.onerror = null;
    ws.onclose = null;
    try {
      ws.close();
    } catch {
      // already closed
    }
  }
}
