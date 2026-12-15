"use strict";
/**
 * @file RelayPool: several relays behind one subscribe/publish API.
 * @module relay/pool
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.RelayPool = void 0;
const emitter_js_1 = require("./emitter.js");
const connection_js_1 = require("./connection.js");
const DONE = new Set(['failed', 'closed', 'paused']);
class RelayPool extends emitter_js_1.Emitter {
    constructor(urls, options = {}) {
        super();
        this.relays = new Map();
        this.eoseTimeoutMs = options.eoseTimeoutMs ?? 5000;
        this.dedupeSize = options.dedupeSize ?? 2000;
        for (const url of new Set(urls)) {
            const conn = new connection_js_1.RelayConnection(url, options);
            conn.on('state', (s, prev) => this.emit('state', url, s, prev));
            conn.on('notice', (m) => this.emit('notice', url, m));
            conn.on('auth', (c) => this.emit('auth', url, c));
            conn.on('stall', () => this.emit('stall', url));
            conn.on('error', (e) => this.emit('error', url, e));
            this.relays.set(url, conn);
        }
    }
    /** Relay URLs in this pool. */
    get urls() {
        return [...this.relays.keys()];
    }
    /** The connection for one relay (for per-relay control or AUTH). */
    relay(url) {
        return this.relays.get(url);
    }
    /** Current state of every relay. */
    states() {
        const out = {};
        for (const [url, c] of this.relays)
            out[url] = c.state;
        return out;
    }
    /** Connect every relay. Resolves when at least one is open; rejects if all fail. */
    async connect() {
        await Promise.any([...this.relays.values()].map((c) => c.connect()));
    }
    /**
     * Subscribe on every relay. Events are de-duplicated by id. `onEose` fires
     * once, when every relay has sent EOSE (or is down) or after `eoseTimeoutMs`.
     */
    subscribe(filters, handlers, opts = {}) {
        const seen = new Set();
        const eosed = new Set();
        let eoseFired = false;
        let timer = null;
        const fireEose = () => {
            if (eoseFired)
                return;
            eoseFired = true;
            if (timer)
                clearTimeout(timer);
            timer = null;
            handlers.onEose?.();
        };
        const checkEose = () => {
            for (const [url, c] of this.relays) {
                if (!eosed.has(url) && !DONE.has(c.state))
                    return;
            }
            fireEose();
        };
        const handles = [];
        let id = opts.id;
        for (const [url, conn] of this.relays) {
            if (conn.state === 'closed')
                continue;
            const h = conn.subscribe(filters, {
                onEvent: (event, relay) => {
                    if (seen.has(event.id))
                        return;
                    seen.add(event.id);
                    if (seen.size > this.dedupeSize) {
                        const oldest = seen.values().next().value;
                        if (oldest !== undefined)
                            seen.delete(oldest);
                    }
                    handlers.onEvent(event, relay);
                },
                onEose: () => {
                    eosed.add(url);
                    checkEose();
                },
                onClosed: (reason, relay) => {
                    eosed.add(url);
                    handlers.onClosed?.(reason, relay);
                    checkEose();
                }
            }, { id });
            id = h.id;
            handles.push(h);
        }
        if (handlers.onEose)
            timer = setTimeout(fireEose, this.eoseTimeoutMs);
        return {
            id: id ?? '',
            close: () => {
                eoseFired = true;
                if (timer)
                    clearTimeout(timer);
                timer = null;
                for (const h of handles)
                    h.close();
            }
        };
    }
    /** Publish to every relay. One result per relay; failures become `accepted: false`. */
    async publish(event) {
        const conns = [...this.relays.values()].filter((c) => c.state !== 'closed');
        const settled = await Promise.allSettled(conns.map((c) => c.publish(event)));
        return settled.map((r, i) => r.status === 'fulfilled'
            ? r.value
            : {
                accepted: false,
                message: r.reason instanceof Error ? r.reason.message : String(r.reason),
                relay: conns[i].url
            });
    }
    /** Pause every relay (e.g. app in background). */
    pause() {
        for (const c of this.relays.values())
            c.pause();
    }
    /** Resume every paused or failed relay. */
    resume() {
        for (const c of this.relays.values())
            c.resume();
    }
    /** Close every relay for good. */
    close() {
        for (const c of this.relays.values())
            c.close();
        this.removeAllListeners();
    }
}
exports.RelayPool = RelayPool;
