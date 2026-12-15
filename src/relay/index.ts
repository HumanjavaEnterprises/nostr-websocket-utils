/**
 * @file Platform-free relay client (browser, phone, worker, Node 22+)
 * @module relay
 */
export { RelayConnection } from './connection.js';
export type { RelayConnectionOptions, RelayConnectionEvents } from './connection.js';
export { RelayPool } from './pool.js';
export type { RelayPoolOptions, RelayPoolEvents } from './pool.js';
export { Emitter } from './emitter.js';
export {
  QueueOverflowError,
  ConnectionClosedError,
  PublishTimeoutError
} from './types.js';
export type {
  SocketLike,
  SocketFactory,
  RelayState,
  RelayEvent,
  Filter,
  PublishResult,
  SubscribeHandlers,
  SubscribeOptions,
  SubscriptionHandle,
  ReconnectOptions
} from './types.js';
