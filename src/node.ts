/**
 * @file Node entry point: relay server, transport and metrics.
 * Requires the optional peer dependency `ws`.
 * @module nostr-websocket-utils/node
 */

export { NostrWSServer } from './core/server.js';
export { NostrWSServer as NostrServer, createWSServer as createServer } from './core/nostr-server.js';
export { BaseTransport } from './transport/base.js';
export type { TransportOptions } from './transport/base.js';
export { WebSocketTransport } from './transport/websocket.js';
export { RelayMetricsTracker, metricsTracker } from './utils/metrics.js';
export type { RelayMetrics } from './utils/metrics.js';
export { MetricsEndpoint, metricsEndpoint } from './endpoints/metrics.js';
export type { MetricsEndpointOptions } from './endpoints/metrics.js';
export {
  createRateLimiter,
  createConnectionRateLimiter,
  RateLimiterImpl,
  DEFAULT_RATE_LIMITS
} from './utils/rate-limiter.js';
export type { RateLimitConfig, RateLimiter, ConnectionRateLimiter } from './utils/rate-limiter.js';
export { DefaultScoringStrategy, DEFAULT_WEIGHTS } from './types/scoring.js';
export * from './node/types.js';
