"use strict";
/**
 * @file NostrWSClient: single-active-relay client with failover.
 * A thin wrapper over {@link RelayConnection}; for new code prefer
 * {@link RelayPool} (subscribe / publish with OK results).
 * @module core/client
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.NostrWSClient = void 0;
const connection_js_1 = require("../relay/connection.js");
const messages_js_1 = require("../types/messages.js");
const logger_js_1 = require("../utils/logger.js");
const MAX_DELAY = 30000;
/**
 * NostrWSClient handles a WebSocket connection to one of several Nostr relays,
 * failing over between them. REQ subscriptions sent through `sendMessage` are
 * re-sent after a reconnect; CLOSE removes them.
 */
class NostrWSClient {
    /**
     * @param relays - One relay URL or a non-empty list to fail over between
     * @param options - Client options
     */
    constructor(relays, options = {}) {
        this.options = options;
        this.conn = null;
        this.connectionState = messages_js_1.ConnectionState.DISCONNECTED;
        this.reconnectAttempts = 0;
        this.rotation = 0;
        this.reconnectTimeout = null;
        this.buffer = [];
        this.subs = new Map();
        /** When the current connection opened (ms epoch), or 0. */
        this.connectedAt = 0;
        /** Socket still opening, closed by disconnect(). */
        this.opening = null;
        /** Bumped by disconnect() so an in-flight connect() cannot install itself afterwards. */
        this.generation = 0;
        this.relayUrls = typeof relays === 'string' ? [relays] : [...relays];
        if (this.relayUrls.length === 0)
            throw new Error('NostrWSClient needs at least one relay URL');
        this.logger = options.logger ?? logger_js_1.silentLogger;
    }
    /**
     * Connect to the first reachable relay.
     */
    async connect() {
        if (this.connectionState === messages_js_1.ConnectionState.CONNECTED || this.connectionState === messages_js_1.ConnectionState.CONNECTING) {
            return;
        }
        if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
            this.reconnectTimeout = null;
        }
        const reconnecting = this.connectionState === messages_js_1.ConnectionState.RECONNECTING;
        if (!reconnecting) {
            // A connect() called by the user starts a fresh reconnect budget.
            this.reconnectAttempts = 0;
            this.setState(messages_js_1.ConnectionState.CONNECTING);
        }
        const generation = this.generation;
        const count = this.relayUrls.length;
        const start = this.rotation % count;
        let lastError = new Error('No relay URLs given');
        for (let i = 0; i < count; i++) {
            const url = this.relayUrls[(start + i) % count];
            try {
                await this.connectTo(url, generation);
                this.rotation = (start + i) % count;
                return;
            }
            catch (error) {
                if (generation !== this.generation)
                    throw new Error('Disconnected while connecting');
                lastError = error;
                this.logger.warn({ url, error }, 'Relay connection attempt failed, trying next');
            }
        }
        this.logger.error({ error: lastError }, 'Failed to connect to any relay');
        this.rotation++;
        this.handleDisconnect();
        throw lastError instanceof Error ? lastError : new Error('Failed to connect to any relay');
    }
    async connectTo(url, generation) {
        if (url.startsWith('ws://') && !url.includes('localhost') && !url.includes('127.0.0.1')) {
            this.logger.warn({ url }, 'Connecting over plaintext ws://; messages are not encrypted');
        }
        const conn = new connection_js_1.RelayConnection(url, {
            socketFactory: this.options.socketFactory,
            logger: this.logger,
            reconnect: false,
            connectTimeoutMs: this.options.connectionTimeout ?? 5000,
            stallTimeoutMs: 0,
            maxQueue: this.options.queueSize ?? 100
        });
        conn.on('error', (error) => this.options.onError?.(error));
        this.opening = conn;
        try {
            await conn.connect();
        }
        catch (error) {
            conn.close();
            throw error;
        }
        finally {
            if (this.opening === conn)
                this.opening = null;
        }
        if (generation !== this.generation) {
            conn.close();
            throw new Error('Disconnected while connecting');
        }
        this.conn = conn;
        this.connectedAt = Date.now();
        conn.on('message', (_frame, raw) => this.options.onMessage?.(raw));
        conn.on('state', (state) => {
            if (state === 'failed' && this.conn === conn) {
                this.conn = null;
                conn.close();
                this.rotation++; // start the next attempt at the next relay
                this.handleDisconnect();
            }
        });
        this.setState(messages_js_1.ConnectionState.CONNECTED);
        this.logger.info({ url }, 'Connected to relay');
        for (const req of this.subs.values())
            conn.sendRaw(req);
        for (const msg of this.buffer.splice(0))
            conn.sendRaw(msg);
    }
    /**
     * Disconnect from the relay. Pending reconnects are cancelled.
     */
    async disconnect() {
        if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
            this.reconnectTimeout = null;
        }
        this.generation++;
        const conn = this.conn;
        this.conn = null;
        conn?.close();
        this.opening?.close();
        this.opening = null;
        this.buffer.length = 0;
        this.subs.clear();
        this.setState(messages_js_1.ConnectionState.DISCONNECTED);
    }
    /**
     * Send a raw NIP-01 message. Held (bounded by `queueSize`) while
     * reconnecting and sent once connected.
     */
    async sendMessage(message) {
        if (this.connectionState === messages_js_1.ConnectionState.DISCONNECTED ||
            this.connectionState === messages_js_1.ConnectionState.FAILED) {
            throw new Error('Not connected to relay');
        }
        if (message[0] === 'REQ' && typeof message[1] === 'string') {
            this.subs.set(message[1], message);
        }
        else if (message[0] === 'CLOSE' && typeof message[1] === 'string') {
            this.subs.delete(message[1]);
        }
        if (this.conn && this.connectionState === messages_js_1.ConnectionState.CONNECTED) {
            this.conn.sendRaw(message);
            return;
        }
        if (message[0] === 'REQ' || message[0] === 'CLOSE')
            return; // replayed from subs on connect
        this.buffer.push(message);
        const max = this.options.queueSize ?? 100;
        while (this.buffer.length > max)
            this.buffer.shift();
    }
    handleDisconnect() {
        // Restore the budget only after a stable connection (see stableConnectionMs).
        const stableMs = this.options.stableConnectionMs ?? 5000;
        if (this.connectedAt && Date.now() - this.connectedAt >= stableMs)
            this.reconnectAttempts = 0;
        this.connectedAt = 0;
        const max = this.options.retryAttempts ?? Infinity;
        if (this.reconnectAttempts >= max) {
            this.logger.warn('Max reconnection attempts reached');
            this.buffer.length = 0;
            this.setState(messages_js_1.ConnectionState.FAILED);
            return;
        }
        const base = this.options.retryDelay ?? 1000;
        const delay = Math.floor(Math.random() * Math.min(MAX_DELAY, base * 2 ** this.reconnectAttempts));
        this.reconnectAttempts++;
        this.setState(messages_js_1.ConnectionState.RECONNECTING);
        this.logger.info({ attempt: this.reconnectAttempts, delay }, 'Reconnecting');
        this.reconnectTimeout = setTimeout(() => {
            this.reconnectTimeout = null;
            this.connect().catch((error) => this.logger.error({ error }, 'Reconnection failed'));
        }, delay);
    }
    setState(state) {
        if (this.connectionState === state)
            return;
        this.connectionState = state;
        this.options.onStateChange?.(state);
    }
    /**
     * Get the current connection state
     */
    getConnectionState() {
        return this.connectionState;
    }
}
exports.NostrWSClient = NostrWSClient;
