"use strict";
/**
 * @file Main entry point (platform-free: browsers, phones, workers, Node 22+).
 * Server, transport and metrics live in `nostr-websocket-utils/node`.
 * @module nostr-websocket-utils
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
exports.silentLogger = exports.consoleLogger = exports.createLogger = exports.getLogger = exports.MessageQueue = exports.NostrWSClient = void 0;
// Relay client
__exportStar(require("./relay/index.js"), exports);
// Compatibility client and queue
var client_js_1 = require("./core/client.js");
Object.defineProperty(exports, "NostrWSClient", { enumerable: true, get: function () { return client_js_1.NostrWSClient; } });
var queue_js_1 = require("./core/queue.js");
Object.defineProperty(exports, "MessageQueue", { enumerable: true, get: function () { return queue_js_1.MessageQueue; } });
// Logging
var logger_js_1 = require("./utils/logger.js");
Object.defineProperty(exports, "getLogger", { enumerable: true, get: function () { return logger_js_1.getLogger; } });
Object.defineProperty(exports, "createLogger", { enumerable: true, get: function () { return logger_js_1.createLogger; } });
Object.defineProperty(exports, "consoleLogger", { enumerable: true, get: function () { return logger_js_1.consoleLogger; } });
Object.defineProperty(exports, "silentLogger", { enumerable: true, get: function () { return logger_js_1.silentLogger; } });
// Crypto operations
__exportStar(require("./crypto/index.js"), exports);
// NIP implementations
__exportStar(require("./nips/index.js"), exports);
// Type definitions
__exportStar(require("./types/index.js"), exports);
