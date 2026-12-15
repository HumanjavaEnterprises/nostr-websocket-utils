"use strict";
/**
 * @file RelayConnection: one Nostr relay over the platform WebSocket.
 * Reconnect with backoff and full jitter, subscriptions restored after every
 * reconnect, stall watchdog, pause/resume, bounded send queue, and NIP-01
 * publish results.
 * @module relay/connection
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.RelayConnection = void 0;
const emitter_js_1 = require("./emitter.js");
const types_js_1 = require("./types.js");
const nip_01_js_1 = require("../nips/nip-01.js");
const logger_js_1 = require("../utils/logger.js");
const OPEN = 1;
const utf8 = new TextEncoder();
let subCounter = 0;
const subPrefix = Math.random().toString(36).slice(2, 8);
function defaultSocketFactory(url) {
    const WS = globalThis.WebSocket;
    if (!WS) {
        throw new Error('No global WebSocket in this runtime; pass socketFactory');
    }
    return new WS(url);
}
function toError(ev) {
    if (ev instanceof Error)
        return ev;
    const inner = ev ?? {};
    if (inner.error instanceof Error)
        return inner.error;
    return new Error(typeof inner.message === 'string' ? inner.message : 'WebSocket error');
}
class RelayConnection extends emitter_js_1.Emitter {
    constructor(url, options = {}) {
        super();
        this.ws = null;
        this._state = 'idle';
        this.attempts = 0;
        this.reconnectTimer = null;
        this.watchdogTimer = null;
        this.connectTimer = null;
        this.waiters = [];
        this.subs = new Map();
        this.pending = new Map();
        this.queue = [];
        /** When the current socket opened (ms epoch), or 0. */
        this.openedAt = 0;
        this.url = url;
        this.factory = options.socketFactory ?? defaultSocketFactory;
        this.log = options.logger ?? logger_js_1.silentLogger;
        this.reconnectOpts =
            options.reconnect === false
                ? null
                : {
                    initialMs: options.reconnect?.initialMs ?? 500,
                    maxMs: options.reconnect?.maxMs ?? 30000,
                    maxAttempts: options.reconnect?.maxAttempts ?? Infinity,
                    stableMs: options.reconnect?.stableMs ?? 5000
                };
        this.connectTimeoutMs = options.connectTimeoutMs ?? 10000;
        this.stallTimeoutMs = options.stallTimeoutMs ?? 60000;
        this.publishTimeoutMs = options.publishTimeoutMs ?? 10000;
        this.maxQueue = Math.max(1, options.maxQueue ?? 100);
        this.maxMessageBytes = options.maxMessageBytes ?? 512 * 1024;
    }
    /** Current connection state. */
    get state() {
        return this._state;
    }
    /** Number of active subscriptions. */
    get subscriptionCount() {
        return this.subs.size;
    }
    /** Number of frames waiting for the socket to open. */
    get queueSize() {
        return this.queue.length;
    }
    /**
     * Open the connection. Resolves when the socket is open; rejects if this
     * attempt fails (automatic reconnect, if enabled, keeps trying).
     */
    connect() {
        if (this._state === 'closed')
            return Promise.reject(new types_js_1.ConnectionClosedError());
        if (this._state === 'open')
            return Promise.resolve();
        const p = new Promise((resolve, reject) => this.waiters.push({ resolve, reject }));
        if (this._state === 'paused' || this._state === 'failed' || this._state === 'idle') {
            this.attempts = 0;
            this.openSocket();
        }
        else if (this._state === 'reconnecting' && !this.ws) {
            this.openSocket();
        }
        return p;
    }
    /**
     * Subscribe with NIP-01 filters. The subscription is sent now if connected
     * and re-sent after every reconnect until closed.
     */
    subscribe(filters, handlers, opts = {}) {
        if (this._state === 'closed')
            throw new types_js_1.ConnectionClosedError();
        const id = opts.id ?? `${subPrefix}${(++subCounter).toString(36)}`;
        this.subs.set(id, { filters, handlers, eosed: false });
        if (this.isOpen()) {
            this.rawSend(JSON.stringify(['REQ', id, ...filters]));
        }
        this.ensureConnecting();
        this.armWatchdog();
        return {
            id,
            close: () => this.unsubscribe(id)
        };
    }
    /**
     * Publish a signed event. Resolves with the relay's OK result
     * (`accepted: false` is a normal result, not an error). Rejects on timeout,
     * queue overflow, or close.
     */
    publish(event) {
        if (this._state === 'closed')
            return Promise.reject(new types_js_1.ConnectionClosedError());
        const existing = this.pending.get(event.id);
        if (existing)
            return existing.promise;
        let resolve;
        let reject;
        const promise = new Promise((res, rej) => {
            resolve = res;
            reject = rej;
        });
        const timer = setTimeout(() => this.failPublish(event.id, new types_js_1.PublishTimeoutError()), this.publishTimeoutMs);
        const frame = JSON.stringify(['EVENT', event]);
        this.pending.set(event.id, { promise, resolve, reject, timer, frame });
        this.enqueueOrSend(frame, event.id);
        this.ensureConnecting();
        return promise;
    }
    /** Send any frame (e.g. AUTH). Queued while disconnected. */
    sendRaw(frame) {
        if (this._state === 'closed')
            throw new types_js_1.ConnectionClosedError();
        this.enqueueOrSend(JSON.stringify(frame));
        this.ensureConnecting();
    }
    /**
     * Close the socket on purpose (e.g. app going to background). Subscriptions
     * and the queue are kept; nothing reconnects until `resume()`.
     */
    pause() {
        if (this._state === 'closed' || this._state === 'paused')
            return;
        this.clearTimers();
        this.dropSocket();
        this.rejectWaiters(new types_js_1.ConnectionClosedError('Relay connection paused'));
        this.setState('paused');
    }
    /** Reconnect now after `pause()` (or a failure), restoring subscriptions. */
    resume() {
        if (this._state !== 'paused' && this._state !== 'failed')
            return;
        this.attempts = 0;
        this.openSocket();
    }
    /** Close for good: ends subscriptions, rejects pending publishes. */
    close() {
        if (this._state === 'closed')
            return;
        if (this.isOpen()) {
            for (const id of this.subs.keys())
                this.rawSend(JSON.stringify(['CLOSE', id]));
        }
        this.clearTimers();
        this.dropSocket();
        this.subs.clear();
        this.queue.length = 0;
        this.rejectAllPending(new types_js_1.ConnectionClosedError());
        this.rejectWaiters(new types_js_1.ConnectionClosedError());
        this.setState('closed');
        this.removeAllListeners();
    }
    // ─── internals ───────────────────────────────────────────────────────────
    isOpen() {
        return this._state === 'open' && !!this.ws && this.ws.readyState === OPEN;
    }
    setState(next) {
        const prev = this._state;
        if (prev === next)
            return;
        this._state = next;
        this.log.debug({ url: this.url, state: next, prev }, 'relay state');
        this.emit('state', next, prev);
    }
    ensureConnecting() {
        if (this._state === 'idle') {
            this.openSocket();
        }
    }
    openSocket() {
        this.clearTimers();
        this.dropSocket();
        this.openedAt = 0;
        this.setState(this.attempts > 0 ? 'reconnecting' : 'connecting');
        let ws;
        try {
            ws = this.factory(this.url);
        }
        catch (e) {
            this.emit('error', toError(e));
            this.onSocketGone();
            return;
        }
        this.ws = ws;
        this.connectTimer = setTimeout(() => {
            if (this.ws === ws && ws.readyState !== OPEN) {
                this.log.warn({ url: this.url }, 'relay connect timeout');
                this.dropSocket();
                this.onSocketGone();
            }
        }, this.connectTimeoutMs);
        ws.onopen = () => {
            if (this.ws !== ws)
                return;
            this.clearConnectTimer();
            this.openedAt = Date.now();
            this.setState('open');
            for (const [id, sub] of this.subs) {
                this.rawSend(JSON.stringify(['REQ', id, ...sub.filters]));
            }
            // Publishes sent on an earlier socket but never acknowledged.
            const queuedIds = new Set(this.queue.map((q) => q.eventId));
            for (const [id, p] of this.pending) {
                if (!queuedIds.has(id))
                    this.rawSend(p.frame);
            }
            const queued = this.queue.splice(0);
            for (const q of queued)
                this.rawSend(q.data);
            this.armWatchdog();
            const waiters = this.waiters.splice(0);
            for (const w of waiters)
                w.resolve();
        };
        ws.onmessage = (ev) => {
            if (this.ws !== ws)
                return;
            this.armWatchdog();
            this.handleFrame(ev.data);
        };
        ws.onerror = (ev) => {
            if (this.ws !== ws)
                return;
            this.emit('error', toError(ev));
        };
        ws.onclose = (ev) => {
            if (this.ws !== ws)
                return;
            this.log.info({ url: this.url, code: ev?.code }, 'relay socket closed');
            this.ws = null;
            this.onSocketGone();
        };
    }
    onSocketGone() {
        this.clearConnectTimer();
        this.clearWatchdog();
        this.rejectWaiters(new Error(`Could not connect to ${this.url}`));
        if (this._state === 'paused' || this._state === 'closed')
            return;
        const r = this.reconnectOpts;
        // Restore the budget only after the socket stayed up for stableMs, so a
        // relay that accepts (maybe sends a NOTICE) and then drops still runs out.
        if (r && this.openedAt && Date.now() - this.openedAt >= r.stableMs)
            this.attempts = 0;
        this.openedAt = 0;
        if (!r || this.attempts >= r.maxAttempts) {
            this.queue.length = 0;
            this.rejectAllPending(new types_js_1.ConnectionClosedError('Relay connection failed'));
            this.setState('failed');
            return;
        }
        const ceiling = Math.min(r.maxMs, r.initialMs * 2 ** this.attempts);
        const delay = Math.floor(Math.random() * ceiling);
        this.attempts++;
        this.setState('reconnecting');
        this.log.info({ url: this.url, attempt: this.attempts, delay }, 'relay reconnect scheduled');
        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.openSocket();
        }, delay);
    }
    handleFrame(data) {
        const raw = typeof data === 'string' ? data : String(data);
        // A UTF-8 byte is at least one UTF-16 unit, so only measure when it could matter.
        if (raw.length > this.maxMessageBytes || (raw.length * 3 > this.maxMessageBytes && utf8.encode(raw).length > this.maxMessageBytes)) {
            this.log.warn({ url: this.url, length: raw.length }, 'dropped oversize frame');
            return;
        }
        let frame;
        try {
            frame = JSON.parse(raw);
        }
        catch {
            this.log.warn({ url: this.url }, 'dropped non-JSON frame');
            return;
        }
        if (!(0, nip_01_js_1.validateMessage)(frame)) {
            this.log.warn({ url: this.url }, 'dropped malformed frame');
            return;
        }
        const msg = frame;
        this.emit('message', msg, raw);
        switch (msg[0]) {
            case 'EVENT': {
                if (msg.length < 3)
                    return;
                const sub = this.subs.get(msg[1]);
                if (sub)
                    sub.handlers.onEvent(msg[2], this.url);
                return;
            }
            case 'EOSE': {
                const sub = this.subs.get(msg[1]);
                if (sub && !sub.eosed) {
                    sub.eosed = true;
                    sub.handlers.onEose?.();
                }
                return;
            }
            case 'OK': {
                const p = this.pending.get(msg[1]);
                if (!p)
                    return;
                clearTimeout(p.timer);
                this.pending.delete(msg[1]);
                p.resolve({ accepted: msg[2], message: msg[3] ?? '', relay: this.url });
                return;
            }
            case 'CLOSED': {
                const id = msg[1];
                const sub = this.subs.get(id);
                if (!sub)
                    return;
                this.subs.delete(id);
                if (this.subs.size === 0)
                    this.clearWatchdog();
                sub.handlers.onClosed?.(msg[2] ?? '', this.url);
                return;
            }
            case 'NOTICE':
                this.emit('notice', msg[1]);
                return;
            case 'AUTH':
                if (typeof msg[1] === 'string')
                    this.emit('auth', msg[1]);
                return;
            default:
                return;
        }
    }
    unsubscribe(id) {
        if (!this.subs.delete(id))
            return;
        if (this.isOpen())
            this.rawSend(JSON.stringify(['CLOSE', id]));
        if (this.subs.size === 0)
            this.clearWatchdog();
    }
    enqueueOrSend(data, eventId) {
        if (this.isOpen()) {
            this.rawSend(data);
            return;
        }
        this.queue.push({ data, eventId });
        while (this.queue.length > this.maxQueue) {
            const dropped = this.queue.shift();
            if (dropped?.eventId)
                this.failPublish(dropped.eventId, new types_js_1.QueueOverflowError());
        }
    }
    rawSend(data) {
        try {
            this.ws?.send(data);
        }
        catch (e) {
            this.emit('error', toError(e));
        }
    }
    failPublish(id, error) {
        const p = this.pending.get(id);
        if (!p)
            return;
        clearTimeout(p.timer);
        this.pending.delete(id);
        const i = this.queue.findIndex((q) => q.eventId === id);
        if (i >= 0)
            this.queue.splice(i, 1);
        p.reject(error);
    }
    rejectAllPending(error) {
        for (const id of [...this.pending.keys()])
            this.failPublish(id, error);
    }
    rejectWaiters(error) {
        const waiters = this.waiters.splice(0);
        for (const w of waiters)
            w.reject(error);
    }
    armWatchdog() {
        this.clearWatchdog();
        if (this.stallTimeoutMs <= 0 || this.subs.size === 0 || !this.isOpen())
            return;
        this.watchdogTimer = setTimeout(() => {
            this.watchdogTimer = null;
            this.log.warn({ url: this.url }, 'relay stalled; reconnecting');
            this.emit('stall');
            this.dropSocket();
            this.onSocketGone();
        }, this.stallTimeoutMs);
    }
    clearWatchdog() {
        if (this.watchdogTimer)
            clearTimeout(this.watchdogTimer);
        this.watchdogTimer = null;
    }
    clearConnectTimer() {
        if (this.connectTimer)
            clearTimeout(this.connectTimer);
        this.connectTimer = null;
    }
    clearTimers() {
        if (this.reconnectTimer)
            clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
        this.clearWatchdog();
        this.clearConnectTimer();
    }
    dropSocket() {
        const ws = this.ws;
        if (!ws)
            return;
        this.ws = null;
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        try {
            ws.close();
        }
        catch {
            // already closed
        }
    }
}
exports.RelayConnection = RelayConnection;
