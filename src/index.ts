/**
 * @file Main entry point for the nostr-websocket-utils library
 * @module nostr-websocket-utils
 */

// Core functionality
export { NostrWSClient } from './core/client.js';
export { NostrWSServer } from './core/server.js';
export { NostrWSServer as NostrServer } from './core/nostr-server.js';
export { createWSServer as createServer } from './core/nostr-server.js';

// Inbound frame validation + event verification
export { parseRelayMessage, validateRelayMessage } from './core/relay-message.js';
export type {
  RelayMessage,
  RelayEventMessage,
  RelayOkMessage,
  RelayEoseMessage,
  RelayClosedMessage,
  RelayNoticeMessage,
  RelayAuthMessage,
  RelayCountMessage,
  ParseRelayMessageResult,
} from './core/relay-message.js';
export { verifyEvent } from './core/verify.js';
export { MessageQueue } from './core/queue.js';
export type { NostrWSClientOptions, WebSocketLike, WebSocketConstructor } from './types/websocket.js';

// Utilities
export { getLogger, createLogger } from './utils/logger.js';
export type { LogLevel } from './utils/logger.js';

// Crypto operations
export * from './crypto/index.js';

// NIP implementations
export * from './nips/index.js';

// Type definitions
export * from './types/index.js';
