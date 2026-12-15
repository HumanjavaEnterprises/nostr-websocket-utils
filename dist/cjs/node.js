"use strict";
/**
 * @file Node entry point: relay server, transport and metrics.
 * Requires the optional peer dependency `ws`.
 * @module nostr-websocket-utils/node
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_WEIGHTS = exports.DefaultScoringStrategy = exports.DEFAULT_RATE_LIMITS = exports.RateLimiterImpl = exports.createConnectionRateLimiter = exports.createRateLimiter = exports.metricsEndpoint = exports.MetricsEndpoint = exports.metricsTracker = exports.RelayMetricsTracker = exports.WebSocketTransport = exports.BaseTransport = exports.createServer = exports.NostrServer = exports.NostrWSServer = void 0;
var server_js_1 = require("./core/server.js");
Object.defineProperty(exports, "NostrWSServer", { enumerable: true, get: function () { return server_js_1.NostrWSServer; } });
var nostr_server_js_1 = require("./core/nostr-server.js");
Object.defineProperty(exports, "NostrServer", { enumerable: true, get: function () { return nostr_server_js_1.NostrWSServer; } });
Object.defineProperty(exports, "createServer", { enumerable: true, get: function () { return nostr_server_js_1.createWSServer; } });
var base_js_1 = require("./transport/base.js");
Object.defineProperty(exports, "BaseTransport", { enumerable: true, get: function () { return base_js_1.BaseTransport; } });
var websocket_js_1 = require("./transport/websocket.js");
Object.defineProperty(exports, "WebSocketTransport", { enumerable: true, get: function () { return websocket_js_1.WebSocketTransport; } });
var metrics_js_1 = require("./utils/metrics.js");
Object.defineProperty(exports, "RelayMetricsTracker", { enumerable: true, get: function () { return metrics_js_1.RelayMetricsTracker; } });
Object.defineProperty(exports, "metricsTracker", { enumerable: true, get: function () { return metrics_js_1.metricsTracker; } });
var metrics_js_2 = require("./endpoints/metrics.js");
Object.defineProperty(exports, "MetricsEndpoint", { enumerable: true, get: function () { return metrics_js_2.MetricsEndpoint; } });
Object.defineProperty(exports, "metricsEndpoint", { enumerable: true, get: function () { return metrics_js_2.metricsEndpoint; } });
var rate_limiter_js_1 = require("./utils/rate-limiter.js");
Object.defineProperty(exports, "createRateLimiter", { enumerable: true, get: function () { return rate_limiter_js_1.createRateLimiter; } });
Object.defineProperty(exports, "createConnectionRateLimiter", { enumerable: true, get: function () { return rate_limiter_js_1.createConnectionRateLimiter; } });
Object.defineProperty(exports, "RateLimiterImpl", { enumerable: true, get: function () { return rate_limiter_js_1.RateLimiterImpl; } });
Object.defineProperty(exports, "DEFAULT_RATE_LIMITS", { enumerable: true, get: function () { return rate_limiter_js_1.DEFAULT_RATE_LIMITS; } });
var scoring_js_1 = require("./types/scoring.js");
Object.defineProperty(exports, "DefaultScoringStrategy", { enumerable: true, get: function () { return scoring_js_1.DefaultScoringStrategy; } });
Object.defineProperty(exports, "DEFAULT_WEIGHTS", { enumerable: true, get: function () { return scoring_js_1.DEFAULT_WEIGHTS; } });
__exportStar(require("./node/types.js"), exports);
