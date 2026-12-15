/**
 * @file RelayPool: several relays behind one subscribe/publish API.
 * @module relay/pool
 */
import { Emitter } from './emitter.js';
import { RelayConnection, type RelayConnectionOptions } from './connection.js';
import type { Filter, PublishResult, RelayEvent, RelayState, SubscribeHandlers, SubscribeOptions, SubscriptionHandle } from './types.js';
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
export declare class RelayPool extends Emitter<RelayPoolEvents> {
    private readonly relays;
    private readonly eoseTimeoutMs;
    private readonly dedupeSize;
    constructor(urls: string[], options?: RelayPoolOptions);
    /** Relay URLs in this pool. */
    get urls(): string[];
    /** The connection for one relay (for per-relay control or AUTH). */
    relay(url: string): RelayConnection | undefined;
    /** Current state of every relay. */
    states(): Record<string, RelayState>;
    /** Connect every relay. Resolves when at least one is open; rejects if all fail. */
    connect(): Promise<void>;
    /**
     * Subscribe on every relay. Events are de-duplicated by id. `onEose` fires
     * once, when every relay has sent EOSE (or is down) or after `eoseTimeoutMs`.
     */
    subscribe(filters: Filter[], handlers: SubscribeHandlers, opts?: SubscribeOptions): SubscriptionHandle;
    /** Publish to every relay. One result per relay; failures become `accepted: false`. */
    publish(event: RelayEvent): Promise<PublishResult[]>;
    /** Pause every relay (e.g. app in background). */
    pause(): void;
    /** Resume every paused or failed relay. */
    resume(): void;
    /** Close every relay for good. */
    close(): void;
}
