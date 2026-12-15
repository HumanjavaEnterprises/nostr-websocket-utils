/**
 * @file NostrWSClient options (platform-free)
 * @module types/client
 */
import type { Logger } from './logger.js';
import type { SocketFactory } from '../relay/types.js';
import type { ConnectionState } from './messages.js';
/**
 * NostrWSClient configuration options
 */
export interface NostrWSClientOptions {
    /** Logger (pino-compatible). Defaults to silent. */
    logger?: Logger;
    /** Socket constructor. Defaults to the platform `WebSocket`. */
    socketFactory?: SocketFactory;
    /** Connection timeout per relay in ms. Default 5000. */
    connectionTimeout?: number;
    /**
     * Reconnect attempts after a dropped connection. Default Infinity
     * (0 disables). Backoff is exponential with full jitter, capped at 30 s.
     */
    retryAttempts?: number;
    /** First backoff ceiling in ms. Default 1000. */
    retryDelay?: number;
    /**
     * A connection must stay up this many ms before the reconnect budget and
     * backoff reset. Default 5000, so a relay that accepts and then drops is not
     * retried forever.
     */
    stableConnectionMs?: number;
    /** Maximum messages held while disconnected. Default 100. */
    queueSize?: number;
    /** @deprecated No effect since 0.6.0; queued messages are sent once on reconnect. */
    maxRetries?: number;
    /** Raw message callback, called with each valid frame's text. */
    onMessage?: (message: string) => void;
    /** Error callback. */
    onError?: (error: Error) => void;
    /** Connection state callback. */
    onStateChange?: (state: ConnectionState) => void;
}
