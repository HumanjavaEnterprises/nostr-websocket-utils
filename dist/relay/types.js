/**
 * @file Platform-free relay types (browser, phone webview, worker, Node 22+)
 * @module relay/types
 */
/** Raised when a queued publish is evicted because the send queue is full. */
export class QueueOverflowError extends Error {
    constructor() {
        super('Send queue full; oldest item dropped');
        this.name = 'QueueOverflowError';
    }
}
/** Raised for publishes still pending when a connection is closed or fails. */
export class ConnectionClosedError extends Error {
    constructor(message = 'Relay connection closed') {
        super(message);
        this.name = 'ConnectionClosedError';
    }
}
/** Raised when a relay does not answer a publish with OK in time. */
export class PublishTimeoutError extends Error {
    constructor() {
        super('Timed out waiting for relay OK');
        this.name = 'PublishTimeoutError';
    }
}
