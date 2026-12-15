"use strict";
/**
 * @file Screening of inbound client -> relay frames for the server helpers
 * @module core/server-guard
 *
 * Node-only (used by the `ws`-based servers). Protects the server from one
 * client: replies are never queued past `maxBufferedBytes` (a client that does
 * not read is terminated), frames are processed in order with a bounded
 * backlog, verification yields to the event loop between frames so other
 * clients keep being served, and repeated verification failures close the
 * client with 1008.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_HANDLER_TIMEOUT_MS = exports.VERIFICATION_FAILURE_WINDOW_MS = exports.DEFAULT_MAX_VERIFICATION_FAILURES = exports.DEFAULT_MAX_BUFFERED_BYTES = exports.DEFAULT_MAX_PENDING_PER_CLIENT = exports.DEFAULT_MAX_SUBSCRIPTIONS_PER_CLIENT = void 0;
exports.closeClient = closeClient;
exports.isClientClosed = isClientClosed;
exports.reply = reply;
exports.screenClientMessage = screenClientMessage;
exports.createClientFrameQueue = createClientFrameQueue;
const nip_01_js_1 = require("../nips/nip-01.js");
const handlers_js_1 = require("../crypto/handlers.js");
/** Default cap on open subscriptions per connected client. */
exports.DEFAULT_MAX_SUBSCRIPTIONS_PER_CLIENT = 20;
/** Default cap on frames waiting to be processed for one client. */
exports.DEFAULT_MAX_PENDING_PER_CLIENT = 1000;
/** Default cap on bytes queued for sending to one client before it is terminated. */
exports.DEFAULT_MAX_BUFFERED_BYTES = 1024 * 1024;
/** Default number of verification failures (per window) before a client is closed. */
exports.DEFAULT_MAX_VERIFICATION_FAILURES = 20;
/** Window for counting verification failures (ms). */
exports.VERIFICATION_FAILURE_WINDOW_MS = 60000;
/** Default time a handler may take for one frame before the queue moves on (ms). */
exports.DEFAULT_HANDLER_TIMEOUT_MS = 30000;
/** WebSocket close code for policy violations. */
const POLICY_VIOLATION = 1008;
/** readyState of a closed socket. */
const CLOSED = 3;
/** How long a closed client gets to finish the close handshake before it is terminated (ms). */
const CLOSE_GRACE_MS = 1000;
const CLIENT_TYPES = new Set(['EVENT', 'REQ', 'CLOSE', 'AUTH', 'COUNT']);
const states = new WeakMap();
function stateFor(socket) {
    let state = states.get(socket);
    if (!state) {
        state = { closed: false, failures: [] };
        states.set(socket, state);
    }
    return state;
}
/** Close a client for a policy violation; later frames from it are ignored. */
function closeClient(socket, reason) {
    const state = stateFor(socket);
    if (state.closed)
        return;
    state.closed = true;
    try {
        socket.close(POLICY_VIOLATION, reason);
    }
    catch {
        socket.terminate?.();
        return;
    }
    // A client that does not read never completes the close handshake: drop it.
    const timer = setTimeout(() => {
        if (socket.readyState !== CLOSED)
            socket.terminate?.();
    }, CLOSE_GRACE_MS);
    timer.unref?.();
}
/** Whether the guard has already closed this client. */
function isClientClosed(socket) {
    return stateFor(socket).closed;
}
/**
 * Send a reply unless the client has stopped reading: if its unsent data is
 * over `maxBufferedBytes`, the socket is terminated instead.
 */
function reply(socket, frame, options) {
    const state = stateFor(socket);
    if (state.closed)
        return;
    if (socket.bufferedAmount > (options.maxBufferedBytes ?? exports.DEFAULT_MAX_BUFFERED_BYTES)) {
        state.closed = true;
        if (socket.terminate)
            socket.terminate();
        else
            socket.close(POLICY_VIOLATION, 'not reading');
        return;
    }
    try {
        socket.send(JSON.stringify(frame));
    }
    catch {
        // socket already closing
    }
}
function recordVerificationFailure(socket, options) {
    const state = stateFor(socket);
    const now = Date.now();
    state.failures = state.failures.filter(t => now - t < exports.VERIFICATION_FAILURE_WINDOW_MS);
    state.failures.push(now);
    if (state.failures.length >= (options.maxVerificationFailures ?? exports.DEFAULT_MAX_VERIFICATION_FAILURES)) {
        closeClient(socket, 'too many invalid events');
    }
}
/**
 * Parse and check one client frame. Returns the message to hand to `onMessage`,
 * or `null` after answering the client (NOTICE / OK false / CLOSED) itself.
 */
async function screenClientMessage(raw, socket, options = {}) {
    if (stateFor(socket).closed)
        return null;
    let message;
    try {
        message = JSON.parse(raw);
    }
    catch {
        reply(socket, ['NOTICE', 'invalid: message is not JSON'], options);
        return null;
    }
    const type = Array.isArray(message) ? message[0] : undefined;
    const shapeOk = typeof type === 'string' &&
        CLIENT_TYPES.has(type) &&
        (0, nip_01_js_1.validateMessage)(message) &&
        // client EVENT is ["EVENT", <event>]; client AUTH carries a signed event
        !(type === 'EVENT' && message.length !== 2) &&
        !(type === 'AUTH' && typeof message[1] !== 'object');
    if (!shapeOk) {
        reply(socket, ['NOTICE', 'invalid: malformed message'], options);
        return null;
    }
    const frame = message;
    if ((type === 'EVENT' || type === 'AUTH') && options.verifyEvents !== false) {
        if (!(await (0, handlers_js_1.verifyEvent)(frame[1]))) {
            reply(socket, ['OK', frame[1].id, false, 'invalid: bad event id or signature'], options);
            recordVerificationFailure(socket, options);
            return null;
        }
    }
    if (type === 'REQ') {
        const subId = frame[1];
        const max = options.maxSubscriptionsPerClient ?? exports.DEFAULT_MAX_SUBSCRIPTIONS_PER_CLIENT;
        if (!socket.subscriptions.has(subId) && socket.subscriptions.size >= max) {
            reply(socket, ['CLOSED', subId, `error: too many subscriptions (max ${max})`], options);
            return null;
        }
        socket.subscriptions.add(subId);
    }
    else if (type === 'CLOSE') {
        socket.subscriptions.delete(frame[1]);
    }
    return frame;
}
const yieldToEventLoop = () => new Promise(resolve => setImmediate(resolve));
/**
 * Process one client's frames strictly in arrival order (verification is
 * async), yielding to the event loop between frames, with a bound on how many
 * may wait (overflow closes the client with 1008) and a per-frame handler
 * timeout. Returns a function that accepts the next frame.
 */
function createClientFrameQueue(socket, handle, options = {}) {
    const maxPending = options.maxPendingPerClient ?? exports.DEFAULT_MAX_PENDING_PER_CLIENT;
    const timeoutMs = options.handlerTimeoutMs ?? exports.DEFAULT_HANDLER_TIMEOUT_MS;
    let pending = 0;
    // The onConnection wait gets the same budget as a handler: if it does not
    // settle in time it is reported and frames are processed anyway.
    let readyTimer;
    let settleReadyTimeout;
    let readyTimedOut = false;
    const readyTimeout = new Promise(resolve => {
        settleReadyTimeout = resolve;
        readyTimer = setTimeout(() => resolve('timeout'), timeoutMs);
    });
    let chain = Promise.race([
        (options.ready ?? Promise.resolve()).then(() => 'done', error => {
            // A rejection after the timeout was already reported is dropped.
            if (!readyTimedOut)
                options.onReadyError?.(error);
            return 'done';
        }),
        readyTimeout,
    ]).then(outcome => {
        clearTimeout(readyTimer);
        if (outcome === 'timeout') {
            readyTimedOut = true;
            options.onTimeout?.(new Error(`onConnection timed out after ${timeoutMs} ms`));
        }
    });
    const runWithTimeout = async (raw) => {
        let timer;
        const timeout = new Promise(resolve => {
            timer = setTimeout(() => resolve('timeout'), timeoutMs);
        });
        try {
            const outcome = await Promise.race([handle(raw).then(() => 'done'), timeout]);
            if (outcome === 'timeout') {
                options.onTimeout?.(new Error(`Message handler timed out after ${timeoutMs} ms`));
            }
        }
        finally {
            clearTimeout(timer);
        }
    };
    const enqueue = (raw) => {
        if (isClientClosed(socket))
            return;
        if (pending >= maxPending) {
            closeClient(socket, 'too many pending messages');
            return;
        }
        pending++;
        chain = chain
            .then(async () => {
            if (isClientClosed(socket))
                return;
            await runWithTimeout(raw);
            await yieldToEventLoop(); // let other clients' I/O run between frames
        })
            .catch(() => { })
            .finally(() => {
            pending--;
        });
    };
    return Object.assign(enqueue, {
        dispose() {
            clearTimeout(readyTimer);
            settleReadyTimeout?.('disposed');
        },
    });
}
