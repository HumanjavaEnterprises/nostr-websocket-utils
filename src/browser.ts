/**
 * @file Browser entry point (also suitable for Deno, Bun and other runtimes
 * with a global WebSocket). It never imports `ws` or any Node built-in and
 * never reads `process`.
 * @module nostr-websocket-utils/browser
 */

import { NostrWSClient } from './core/client-base.js';

// Client (uses globalThis.WebSocket unless options.WebSocket is given)
export { NostrWSClient };
export { MessageQueue } from './core/queue.js';

// Inbound frame validation + event verification
export { parseRelayMessage, validateRelayMessage } from './core/relay-message.js';
export { verifyEvent } from './core/verify.js';

// NIP-01 builders and shape validators
export {
  validateMessage,
  validateEventShape,
  validateEvent,
  createEventMessage,
  createReqMessage,
  createCloseMessage,
  createNoticeMessage,
} from './nips/nip-01.js';

// NIP-11 relay information document
export {
  getRelayInformation,
  relayInfoUrl,
  checkRelayRequirements,
  validateRelayCapabilities,
  scoreRelayCapabilities,
} from './nips/nip-11.js';

export { ConnectionState, MESSAGE_TYPES } from './types/messages.js';
export { createLogger, getLogger } from './utils/logger.js';

// Types
export type { NostrWSMessage, NostrEvent, NostrWSFilter } from './types/messages.js';
export type {
  NostrWSClientOptions,
  WebSocketLike,
  WebSocketConstructor,
} from './types/websocket.js';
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
export type { RelayInformation } from './nips/nip-11.js';
export type { Logger, LogLevel } from './utils/logger.js';

export default {
  NostrWSClient,
};
