/**
 * @file Node-only types (server, transport, metrics). These reference the
 * `ws` package types; install `ws` and `@types/ws` to use them.
 * @module node/types
 */
import type { NostrWSMessage } from '../types/messages.js';
import type { ExtendedWebSocket } from '../types/websocket.js';

export type {
  ExtendedWebSocket,
  NostrWSServerOptions,
  NostrWSServerSocket,
  NostrWSServerMessage,
  NostrWSServerClientMessage,
  NostrWSConnectionState,
  NostrWSEventHandlers
} from '../types/websocket.js';
export type { NostrWSSocket } from '../types/socket.js';
export type { NostrWSHandlers } from '../types/handlers.js';
export type { NostrWSOptions as NostrWSNodeOptions } from '../types/options.js';
export type {
  MetricValue,
  TransportData,
  MetricUpdateEvent,
  BaseMetrics,
  ScoringStrategy,
  MetricsProvider
} from '../types/scoring.js';
export type { Transport, TransportMetrics, TransportFactory } from '../types/transport.js';

/**
 * Events emitted by the NostrWSServer
 */
export interface NostrWSServerEvents {
  connection: (client: ExtendedWebSocket) => void;
  message: (message: NostrWSMessage, client: ExtendedWebSocket) => void;
  error: (error: Error) => void;
}
