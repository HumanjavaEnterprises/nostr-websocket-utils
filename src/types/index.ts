/**
 * @file Core type definitions
 * @module types
 */

import type { SocketFactory } from '../relay/types.js';
import type { Logger } from './logger.js';
import type { NostrWSMessage, NostrEvent as MessageNostrEvent } from './messages.js';
import { ConnectionState } from './messages.js';
export { ConnectionState };
export type { NostrWSClientOptions } from './client.js';

// Re-export specific types to avoid ambiguity
export type { NostrWSMessage } from './messages.js';
export type { QueueItem } from './messages.js';
export * from './filters.js';
export * from './relays.js';
export * from './logger.js';
export * from './priority.js';

// Export the NostrEvent from messages.ts as our canonical version
export type NostrEvent = MessageNostrEvent;

/**
 * Retry configuration options
 */
export interface RetryConfig {
  maxAttempts: number;
  initialDelay: number;
  maxDelay: number;
  backoffFactor: number;
}

/**
 * Queue configuration options
 */
export interface QueueConfig {
  maxSize: number;
  maxRetries: number;
  retryDelay: number;
  staleTimeout: number;
}

/**
 * Heartbeat configuration options
 */
export interface HeartbeatConfig {
  interval: number;
  timeout: number;
  maxMissed: number;
}

/**
 * WebSocket client options
 */
export interface NostrWSOptions {
  socketFactory?: SocketFactory;
  connectionTimeout?: number;
  retryAttempts?: number;
  retryDelay?: number;
  onMessage?: (message: string) => void;
  onError?: (error: Error) => void;
  retry?: Partial<RetryConfig>;
  queue?: Partial<QueueConfig>;
  heartbeat?: Partial<HeartbeatConfig>;
  autoReconnect?: boolean;
  bufferMessages?: boolean;
  cleanStaleMessages?: boolean;
  logger?: Logger;
}

/**
 * Represents a subscription to a Nostr relay
 */
export interface NostrWSSubscription {
  /**
   * Channel identifier for the subscription
   */
  channel: string;
  
  /**
   * Filter criteria for the subscription
   */
  filter?: Record<string, unknown>;
}

/**
 * Events emitted by the NostrWSClient
 */
export interface NostrWSClientEvents {
  /**
   * Emitted when the client connects to the relay
   */
  connect: () => void;
  
  /**
   * Emitted when the client disconnects from the relay
   */
  disconnect: () => void;
  
  /**
   * Emitted when the client reconnects to the relay
   */
  reconnect: () => void;
  
  /**
   * Emitted when a message is received from the relay
   * @param message - The received message
   */
  message: (message: NostrWSMessage) => Promise<void>;
  
  /**
   * Emitted when an error occurs
   * @param error - The error that occurred
   */
  error: (error: Error) => void;
  close: () => void;
  stateChange?: (state: ConnectionState) => void;
  heartbeat?: () => void;
}
