/**
 * @file Main entry point (platform-free: browsers, phones, workers, Node 22+).
 * Server, transport and metrics live in `nostr-websocket-utils/node`.
 * @module nostr-websocket-utils
 */

// Relay client
export * from './relay/index.js';

// Compatibility client and queue
export { NostrWSClient } from './core/client.js';
export { MessageQueue } from './core/queue.js';

// Logging
export { getLogger, createLogger, consoleLogger, silentLogger } from './utils/logger.js';
export type { LogLevel } from './utils/logger.js';

// Crypto operations
export * from './crypto/index.js';

// NIP implementations
export * from './nips/index.js';

// Type definitions
export * from './types/index.js';
