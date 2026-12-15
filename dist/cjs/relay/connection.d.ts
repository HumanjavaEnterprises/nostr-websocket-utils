/**
 * @file RelayConnection: one Nostr relay over the platform WebSocket.
 * Reconnect with backoff and full jitter, subscriptions restored after every
 * reconnect, stall watchdog, pause/resume, bounded send queue, and NIP-01
 * publish results.
 * @module relay/connection
 */
import { Emitter } from './emitter.js';
import { type Filter, type PublishResult, type ReconnectOptions, type RelayEvent, type RelayState, type SocketFactory, type SubscribeHandlers, type SubscribeOptions, type SubscriptionHandle } from './types.js';
import type { NostrWSMessage } from '../types/messages.js';
import type { Logger } from '../types/logger.js';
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
export declare class RelayConnection extends Emitter<RelayConnectionEvents> {
    readonly url: string;
    private ws;
    private _state;
    private attempts;
    private reconnectTimer;
    private watchdogTimer;
    private connectTimer;
    private waiters;
    private readonly subs;
    private readonly pending;
    private readonly queue;
    private readonly factory;
    private readonly log;
    private readonly reconnectOpts;
    private readonly connectTimeoutMs;
    private readonly stallTimeoutMs;
    private readonly publishTimeoutMs;
    private readonly maxQueue;
    private readonly maxMessageBytes;
    /** When the current socket opened (ms epoch), or 0. */
    private openedAt;
    constructor(url: string, options?: RelayConnectionOptions);
    /** Current connection state. */
    get state(): RelayState;
    /** Number of active subscriptions. */
    get subscriptionCount(): number;
    /** Number of frames waiting for the socket to open. */
    get queueSize(): number;
    /**
     * Open the connection. Resolves when the socket is open; rejects if this
     * attempt fails (automatic reconnect, if enabled, keeps trying).
     */
    connect(): Promise<void>;
    /**
     * Subscribe with NIP-01 filters. The subscription is sent now if connected
     * and re-sent after every reconnect until closed.
     */
    subscribe(filters: Filter[], handlers: SubscribeHandlers, opts?: SubscribeOptions): SubscriptionHandle;
    /**
     * Publish a signed event. Resolves with the relay's OK result
     * (`accepted: false` is a normal result, not an error). Rejects on timeout,
     * queue overflow, or close.
     */
    publish(event: RelayEvent): Promise<PublishResult>;
    /** Send any frame (e.g. AUTH). Queued while disconnected. */
    sendRaw(frame: NostrWSMessage | unknown[]): void;
    /**
     * Close the socket on purpose (e.g. app going to background). Subscriptions
     * and the queue are kept; nothing reconnects until `resume()`.
     */
    pause(): void;
    /** Reconnect now after `pause()` (or a failure), restoring subscriptions. */
    resume(): void;
    /** Close for good: ends subscriptions, rejects pending publishes. */
    close(): void;
    private isOpen;
    private setState;
    private ensureConnecting;
    private openSocket;
    private onSocketGone;
    private handleFrame;
    private unsubscribe;
    private enqueueOrSend;
    private rawSend;
    private failPublish;
    private rejectAllPending;
    private rejectWaiters;
    private armWatchdog;
    private clearWatchdog;
    private clearConnectTimer;
    private clearTimers;
    private dropSocket;
}
