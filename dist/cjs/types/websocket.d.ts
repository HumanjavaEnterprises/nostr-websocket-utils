/**
 * @file WebSocket type definitions
 * @module types/websocket
 */
import type { WebSocket } from 'ws';
import { MessageType, NostrWSMessage } from './messages.js';
import { MessagePriority } from './priority.js';
import { RateLimitConfig } from '../utils/rate-limiter.js';
import type { Logger } from './logger.js';
export type { NostrWSClientOptions } from './client.js';
/**
 * Extended WebSocket interface with additional properties
 * @interface ExtendedWebSocket
 */
export interface ExtendedWebSocket extends WebSocket {
    /**
     * Whether the WebSocket connection is alive
     */
    isAlive?: boolean;
    /**
     * Set of subscription channels
     */
    subscriptions?: Set<string>;
    /**
     * Unique client identifier
     */
    clientId?: string;
    /**
     * Queue of messages to be sent
     */
    messageQueue?: NostrWSMessage[];
    /**
     * Timestamp of the last ping message
     */
    lastPing?: number;
    /**
     * Timestamp of the last pong message
     */
    lastPong?: number;
}
/**
 * WebSocket client event handlers
 */
export interface NostrWSEventHandlers {
    /**
     * Message handler callback
     */
    onMessage?: (message: string) => void;
    /**
     * Error handler callback
     */
    onError?: (error: Error) => void;
}
/**
 * Queue configuration options
 */
export interface QueueOptions {
    /**
     * Maximum size of the queue
     */
    maxSize?: number;
    /**
     * Maximum number of retries for failed messages
     */
    maxRetries?: number;
    /**
     * Delay between retries in milliseconds
     */
    retryDelay?: number;
    /**
     * Timeout for stale messages in milliseconds
     */
    staleTimeout?: number;
}
/**
 * Message queue item
 */
export interface QueueItem {
    /**
     * Message to be sent
     */
    message: NostrWSMessage;
    /**
     * Message priority
     */
    priority: MessagePriority;
    /**
     * Timestamp when the message was queued
     */
    queuedAt: number;
    /**
     * Number of retries for the message
     */
    retryCount?: number;
}
/**
 * State of the NostrWSClient connection
 * @interface NostrWSConnectionState
 */
export interface NostrWSConnectionState {
    /**
     * Whether the client is currently connected
     */
    isConnected: boolean;
    /**
     * Number of reconnection attempts made
     */
    reconnectAttempts: number;
    /**
     * Last error encountered
     */
    lastError?: string;
}
/**
 * Server configuration options
 * @interface NostrWSServerOptions
 */
export interface NostrWSServerOptions {
    /**
     * Port to listen on
     */
    port: number;
    /**
     * Host to bind to
     */
    host?: string;
    /**
     * Path for the WebSocket endpoint
     */
    path?: string;
    /**
     * Maximum payload size in bytes
     */
    maxPayload?: number;
    /**
     * Maximum number of concurrent connections
     */
    maxConnections?: number;
    /**
     * Ping interval in milliseconds
     */
    pingInterval?: number;
    /**
     * Rate limiting configuration
     */
    rateLimits?: RateLimitConfig;
    /**
     * Verify the id and signature of inbound EVENT / AUTH events before
     * `onMessage` (default `true`). Failures are answered with `OK false`.
     */
    verifyEvents?: boolean;
    /**
     * Maximum open subscriptions per client (default 20). A REQ over the cap is
     * answered with `CLOSED` and not passed to `onMessage`.
     */
    maxSubscriptionsPerClient?: number;
    /**
     * Terminate a client whose unsent replies exceed this many bytes, i.e. one
     * that stopped reading (default 1048576 = 1 MiB).
     */
    maxBufferedBytes?: number;
    /**
     * Close a client with 1008 after this many failed EVENT / AUTH verifications
     * within 60 s (default 20).
     */
    maxVerificationFailures?: number;
    /**
     * Maximum frames waiting to be processed for one client (default 1000).
     * Overflow closes the client with 1008.
     */
    maxPendingPerClient?: number;
    /**
     * If `onConnection`, or `onMessage` for one frame, takes longer than this
     * many ms, it is reported to `onError` and the client's queue moves on
     * (default 30000).
     */
    handlerTimeoutMs?: number;
    /**
     * Logger instance
     */
    logger?: Logger;
    /**
     * Message handler callback
     */
    onMessage?: (message: NostrWSMessage, socket: NostrWSServerSocket) => void | Promise<void>;
    /**
     * Error handler callback
     */
    onError?: (error: Error, socket: NostrWSServerSocket) => void;
    /**
     * Close handler
     */
    onClose?: (socket: NostrWSServerSocket) => void;
    /**
     * Connection handler
     */
    onConnection?: (socket: NostrWSServerSocket) => void | Promise<void>;
}
/**
 * Server message structure
 * @interface NostrWSServerMessage
 */
export type NostrWSServerMessage = NostrWSMessage & {
    /**
     * Unique client identifier
     */
    clientId?: string;
};
/**
 * Extended WebSocket interface for Nostr server
 * @interface NostrWSServerSocket
 */
export interface NostrWSServerSocket extends WebSocket {
    /**
     * Unique client identifier
     */
    clientId: string;
    /**
     * Set of subscription channels
     */
    subscriptions: Set<string>;
    /**
     * Timestamp of the last ping message
     */
    lastPing?: number;
    /**
     * Whether the WebSocket connection is alive
     */
    isAlive: boolean;
}
/**
 * Nostr WebSocket server message with client info
 * @interface NostrWSServerClientMessage
 */
export type NostrWSServerClientMessage = [MessageType, ...unknown[]] & {
    /**
     * Unique client identifier
     */
    clientId?: string;
    /**
     * Timestamp of the message
     */
    timestamp?: number;
};
