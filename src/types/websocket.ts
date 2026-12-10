/**
 * @file WebSocket type definitions
 * @module types/websocket
 */

import type { WebSocket } from 'ws';
import type { MessageType, NostrWSMessage, ConnectionState } from './messages.js';
import type { RelayMessage } from '../core/relay-message.js';
import type { MessagePriority } from './priority.js';
import type { RateLimitConfig } from '../utils/rate-limiter.js';
import type { Logger } from '../utils/logger.js';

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
 * Minimal WHATWG-style WebSocket the client needs. The browser/Deno/Node 22+
 * global `WebSocket` and the `ws` package both satisfy it.
 */
export interface WebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  addEventListener(type: 'open' | 'close' | 'error' | 'message', listener: (event: any) => void): void;
}

/** Constructor for a {@link WebSocketLike}. */
export type WebSocketConstructor = new (url: string) => WebSocketLike;

/**
 * WebSocket client configuration options
 */
export interface NostrWSClientOptions {
  /**
   * Logger instance (default: console logger at level `warn`)
   */
  logger?: Logger;

  /**
   * WebSocket implementation. The Node entry defaults to the `ws` package;
   * the browser entry defaults to `globalThis.WebSocket`.
   */
  WebSocket?: WebSocketConstructor;

  /**
   * Connection timeout in milliseconds (default 5000)
   */
  connectionTimeout?: number;

  /**
   * Number of reconnection attempts after a dropped connection or a failed
   * `connect()` (default 0 = never reconnect). An explicit `disconnect()`
   * never reconnects.
   */
  retryAttempts?: number;

  /**
   * Base delay for exponential reconnect backoff in milliseconds (default 1000, capped at 30 s)
   */
  retryDelay?: number;

  /**
   * Maximum number of queued outbound messages (default 1000)
   */
  queueSize?: number;

  /**
   * Maximum number of retries for a message whose send failed (default 3)
   */
  maxRetries?: number;

  /**
   * Delay between send retries in milliseconds (default 1000). Independent of `retryDelay`.
   */
  queueRetryDelay?: number;

  /**
   * Drop queued messages older than this many milliseconds instead of sending them (default: never)
   */
  staleTimeout?: number;

  /**
   * Verify the id and signature of every inbound EVENT before it reaches
   * `onMessage` (default `true`). Frames that fail are dropped and reported
   * to `onInvalidMessage`.
   */
  verifyEvents?: boolean;

  /**
   * Largest inbound frame accepted, in bytes (default 524288 = 512 KiB).
   * Larger frames are dropped and reported to `onInvalidMessage`. With the
   * Node `ws` implementation, frames over 4x this size close the connection.
   */
  maxMessageBytes?: number;

  /**
   * Maximum number of inbound frames waiting for signature verification and
   * delivery (default 1000). Further frames are dropped while the backlog is
   * full; `onError` is told once per burst.
   */
  maxPendingVerifications?: number;

  /**
   * Deliver EVENT / EOSE / CLOSED / COUNT frames for subscription ids this
   * client never opened through `sendMessage` (default `false`: they are
   * dropped and reported to `onInvalidMessage`).
   */
  allowUnknownSubscriptions?: boolean;

  /**
   * A connection must stay open this long (ms) before the reconnect budget and
   * backoff are restored (default 5000). Valid frames do not count, so a relay
   * that accepts (and maybe sends a NOTICE) then drops is not retried forever.
   */
  stableConnectionMs?: number;

  /**
   * Called with each validated relay frame, already parsed, e.g.
   * `['EVENT', subId, event]`, `['EOSE', subId]`, `['OK', id, true, '']`,
   * `['NOTICE', msg]`, `['CLOSED', subId, msg]`, `['AUTH', challenge]`, `['COUNT', subId, {count}]`.
   */
  onMessage?: (message: RelayMessage) => void | Promise<void>;

  /**
   * Called for every inbound frame that failed validation (it is never passed to `onMessage`).
   */
  onInvalidMessage?: (raw: unknown, reason: string) => void | Promise<void>;

  /**
   * Called whenever the connection state changes.
   */
  onStateChange?: (state: ConnectionState) => void | Promise<void>;

  /**
   * Error handler callback (socket errors, dropped queued messages, ...)
   */
  onError?: (error: Error) => void;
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
   * If `onMessage` (or `onConnection`) takes longer than this many ms for one
   * frame, it is reported to `onError` and the client's queue moves on (default 30000).
   */
  handlerTimeoutMs?: number;
  
  /**
   * Logger instance
   */
  logger?: Logger;
  
  /**
   * Message handler callback
   */
  onMessage?: (message: NostrWSMessage, socket: NostrWSServerSocket) => void;
  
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
  onConnection?: (socket: NostrWSServerSocket) => Promise<void>;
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
}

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
}
