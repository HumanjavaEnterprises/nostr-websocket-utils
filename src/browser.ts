/**
 * @file Browser IIFE bundle (global `NostrWebSocketUtils`). Relay client and
 * NIP-01 wire helpers only; crypto lives in the ESM build.
 */
import { RelayConnection } from './relay/connection.js';
import { RelayPool } from './relay/pool.js';
import { QueueOverflowError, ConnectionClosedError, PublishTimeoutError } from './relay/types.js';
import { NostrWSClient } from './core/client.js';
import { consoleLogger, silentLogger } from './utils/logger.js';
import {
  validateMessage,
  validateEvent,
  createEventMessage,
  createReqMessage,
  createCloseMessage
} from './nips/nip-01.js';
import { ConnectionState } from './types/messages.js';

export {
  RelayConnection,
  RelayPool,
  QueueOverflowError,
  ConnectionClosedError,
  PublishTimeoutError,
  NostrWSClient,
  ConnectionState,
  consoleLogger,
  silentLogger,
  validateMessage,
  validateEvent,
  createEventMessage,
  createReqMessage,
  createCloseMessage
};
export type * from './relay/types.js';
export type { NostrWSMessage } from './types/messages.js';
export type { NostrWSClientOptions } from './types/client.js';
