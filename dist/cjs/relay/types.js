"use strict";
/**
 * @file Platform-free relay types (browser, phone webview, worker, Node 22+)
 * @module relay/types
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PublishTimeoutError = exports.ConnectionClosedError = exports.QueueOverflowError = void 0;
/** Raised when a queued publish is evicted because the send queue is full. */
class QueueOverflowError extends Error {
    constructor() {
        super('Send queue full; oldest item dropped');
        this.name = 'QueueOverflowError';
    }
}
exports.QueueOverflowError = QueueOverflowError;
/** Raised for publishes still pending when a connection is closed or fails. */
class ConnectionClosedError extends Error {
    constructor(message = 'Relay connection closed') {
        super(message);
        this.name = 'ConnectionClosedError';
    }
}
exports.ConnectionClosedError = ConnectionClosedError;
/** Raised when a relay does not answer a publish with OK in time. */
class PublishTimeoutError extends Error {
    constructor() {
        super('Timed out waiting for relay OK');
        this.name = 'PublishTimeoutError';
    }
}
exports.PublishTimeoutError = PublishTimeoutError;
