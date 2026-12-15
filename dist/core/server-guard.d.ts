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
import type { NostrWSMessage } from '../types/messages.js';
/** Default cap on open subscriptions per connected client. */
export declare const DEFAULT_MAX_SUBSCRIPTIONS_PER_CLIENT = 20;
/** Default cap on frames waiting to be processed for one client. */
export declare const DEFAULT_MAX_PENDING_PER_CLIENT = 1000;
/** Default cap on bytes queued for sending to one client before it is terminated. */
export declare const DEFAULT_MAX_BUFFERED_BYTES: number;
/** Default number of verification failures (per window) before a client is closed. */
export declare const DEFAULT_MAX_VERIFICATION_FAILURES = 20;
/** Window for counting verification failures (ms). */
export declare const VERIFICATION_FAILURE_WINDOW_MS = 60000;
/** Default time a handler may take for one frame before the queue moves on (ms). */
export declare const DEFAULT_HANDLER_TIMEOUT_MS = 30000;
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
/** Close a client for a policy violation; later frames from it are ignored. */
export declare function closeClient(socket: GuardSocket, reason: string): void;
/** Whether the guard has already closed this client. */
export declare function isClientClosed(socket: GuardSocket): boolean;
/**
 * Send a reply unless the client has stopped reading: if its unsent data is
 * over `maxBufferedBytes`, the socket is terminated instead.
 */
export declare function reply(socket: GuardSocket, frame: unknown[], options: ClientMessageGuardOptions): void;
/**
 * Parse and check one client frame. Returns the message to hand to `onMessage`,
 * or `null` after answering the client (NOTICE / OK false / CLOSED) itself.
 */
export declare function screenClientMessage(raw: string, socket: GuardSocket, options?: ClientMessageGuardOptions): Promise<NostrWSMessage | null>;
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
export type ClientFrameQueue = ((raw: string) => void) & {
    dispose(): void;
};
/**
 * Process one client's frames strictly in arrival order (verification is
 * async), yielding to the event loop between frames, with a bound on how many
 * may wait (overflow closes the client with 1008) and a per-frame handler
 * timeout. Returns a function that accepts the next frame.
 */
export declare function createClientFrameQueue(socket: GuardSocket, handle: (raw: string) => Promise<void>, options?: ClientFrameQueueOptions): ClientFrameQueue;
