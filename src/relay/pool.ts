/**
 * @file RelayPool: several relays behind one subscribe/publish API.
 * @module relay/pool
 */

import { Emitter } from './emitter.js';
import { RelayConnection, type RelayConnectionOptions } from './connection.js';
import type {
  Filter,
  PublishResult,
  RelayEvent,
  RelayState,
  SubscribeHandlers,
  SubscribeOptions,
  SubscriptionHandle
} from './types.js';

export interface RelayPoolOptions extends RelayConnectionOptions {
  /** Fire `onEose` after this many ms even if some relays never sent EOSE. Default 5000. */
  eoseTimeoutMs?: number;
  /** How many event ids each subscription remembers for de-duplication. Default 2000. */
  dedupeSize?: number;
}

export type RelayPoolEvents = {
  state: (url: string, state: RelayState, prev: RelayState) => void;
  notice: (url: string, message: string) => void;
  auth: (url: string, challenge: string) => void;
  stall: (url: string) => void;
  error: (url: string, error: Error) => void;
};

const DONE: ReadonlySet<RelayState> = new Set<RelayState>(['failed', 'closed', 'paused']);

export class RelayPool extends Emitter<RelayPoolEvents> {
  private readonly relays = new Map<string, RelayConnection>();
  private readonly eoseTimeoutMs: number;
  private readonly dedupeSize: number;

  constructor(urls: string[], options: RelayPoolOptions = {}) {
    super();
    this.eoseTimeoutMs = options.eoseTimeoutMs ?? 5000;
    this.dedupeSize = options.dedupeSize ?? 2000;
    for (const url of new Set(urls)) {
      const conn = new RelayConnection(url, options);
      conn.on('state', (s, prev) => this.emit('state', url, s, prev));
      conn.on('notice', (m) => this.emit('notice', url, m));
      conn.on('auth', (c) => this.emit('auth', url, c));
      conn.on('stall', () => this.emit('stall', url));
      conn.on('error', (e) => this.emit('error', url, e));
      this.relays.set(url, conn);
    }
  }

  /** Relay URLs in this pool. */
  get urls(): string[] {
    return [...this.relays.keys()];
  }

  /** The connection for one relay (for per-relay control or AUTH). */
  relay(url: string): RelayConnection | undefined {
    return this.relays.get(url);
  }

  /** Current state of every relay. */
  states(): Record<string, RelayState> {
    const out: Record<string, RelayState> = {};
    for (const [url, c] of this.relays) out[url] = c.state;
    return out;
  }

  /** Connect every relay. Resolves when at least one is open; rejects if all fail. */
  async connect(): Promise<void> {
    await Promise.any([...this.relays.values()].map((c) => c.connect()));
  }

  /**
   * Subscribe on every relay. Events are de-duplicated by id. `onEose` fires
   * once, when every relay has sent EOSE (or is down) or after `eoseTimeoutMs`.
   */
  subscribe(filters: Filter[], handlers: SubscribeHandlers, opts: SubscribeOptions = {}): SubscriptionHandle {
    const seen = new Set<string>();
    const eosed = new Set<string>();
    let eoseFired = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const fireEose = () => {
      if (eoseFired) return;
      eoseFired = true;
      if (timer) clearTimeout(timer);
      timer = null;
      handlers.onEose?.();
    };
    const checkEose = () => {
      for (const [url, c] of this.relays) {
        if (!eosed.has(url) && !DONE.has(c.state)) return;
      }
      fireEose();
    };

    const handles: SubscriptionHandle[] = [];
    let id = opts.id;
    for (const [url, conn] of this.relays) {
      if (conn.state === 'closed') continue;
      const h = conn.subscribe(
        filters,
        {
          onEvent: (event, relay) => {
            if (seen.has(event.id)) return;
            seen.add(event.id);
            if (seen.size > this.dedupeSize) {
              const oldest = seen.values().next().value;
              if (oldest !== undefined) seen.delete(oldest);
            }
            handlers.onEvent(event, relay);
          },
          onEose: () => {
            eosed.add(url);
            checkEose();
          },
          onClosed: (reason, relay) => {
            eosed.add(url);
            handlers.onClosed?.(reason, relay);
            checkEose();
          }
        },
        { id }
      );
      id = h.id;
      handles.push(h);
    }
    if (handlers.onEose) timer = setTimeout(fireEose, this.eoseTimeoutMs);

    return {
      id: id ?? '',
      close: () => {
        eoseFired = true;
        if (timer) clearTimeout(timer);
        timer = null;
        for (const h of handles) h.close();
      }
    };
  }

  /** Publish to every relay. One result per relay; failures become `accepted: false`. */
  async publish(event: RelayEvent): Promise<PublishResult[]> {
    const conns = [...this.relays.values()].filter((c) => c.state !== 'closed');
    const settled = await Promise.allSettled(conns.map((c) => c.publish(event)));
    return settled.map((r, i) =>
      r.status === 'fulfilled'
        ? r.value
        : {
            accepted: false,
            message: r.reason instanceof Error ? r.reason.message : String(r.reason),
            relay: conns[i].url
          }
    );
  }

  /** Pause every relay (e.g. app in background). */
  pause(): void {
    for (const c of this.relays.values()) c.pause();
  }

  /** Resume every paused or failed relay. */
  resume(): void {
    for (const c of this.relays.values()) c.resume();
  }

  /** Close every relay for good. */
  close(): void {
    for (const c of this.relays.values()) c.close();
    this.removeAllListeners();
  }
}
