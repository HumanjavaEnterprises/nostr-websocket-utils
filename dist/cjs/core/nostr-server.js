"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NostrWSServer = void 0;
exports.createWSServer = createWSServer;
const ws_1 = require("ws");
const logger_js_1 = require("../utils/logger.js");
const server_guard_js_1 = require("./server-guard.js");
const logger = (0, logger_js_1.getLogger)('NostrWSServer');
/**
 * Represents a Nostr WebSocket server
 */
class NostrWSServer {
    /**
     * Creates a new Nostr WebSocket server instance
     *
     * @param {NostrWSServerOptions} options - Server configuration options
     */
    constructor(options) {
        /** Live per-client frame queues, disposed on close and on stop(). */
        this.queues = new Set();
        this.server = new ws_1.WebSocketServer({
            port: options.port,
            host: options.host,
            maxPayload: options.maxPayload || 65536, // 64KB default
        });
        /**
         * Handles incoming WebSocket connections
         *
         * @param {WebSocket} ws - The connected WebSocket client
         */
        this.server.on('connection', (ws) => {
            const socket = ws;
            socket.clientId = globalThis.crypto.randomUUID();
            socket.subscriptions = new Set();
            socket.isAlive = true;
            logger.info(`Client connected: ${socket.clientId}`);
            const reportError = (error) => {
                try {
                    options.onError?.(error instanceof Error ? error : new Error(String(error)), socket);
                }
                catch (e) {
                    logger.error({ error: e }, 'onError handler threw');
                }
            };
            // Attach every listener before running onConnection: a protocol error
            // (e.g. an oversize frame) during an async onConnection must reach the
            // 'error' listener instead of crashing the process, and early frames are
            // held (bounded) until onConnection settles.
            socket.on('error', (error) => {
                logger.error({ error, clientId: socket.clientId }, 'Client error');
                reportError(error);
            });
            socket.on('close', () => {
                logger.info(`Client disconnected: ${socket.clientId}`);
                try {
                    options.onClose?.(socket);
                }
                catch (error) {
                    reportError(error);
                }
            });
            // Rejections (and sync throws) are reported once by the queue.
            const ready = (async () => {
                await options.onConnection?.(socket);
            })();
            // Frames are processed one at a time, in order, with a bounded backlog.
            const enqueue = (0, server_guard_js_1.createClientFrameQueue)(socket, async (raw) => {
                try {
                    // Shape-checked, signature-verified and subscription-capped; invalid
                    // frames are answered here and never reach onMessage.
                    const message = (await (0, server_guard_js_1.screenClientMessage)(raw, socket, options));
                    if (!message)
                        return;
                    await options.onMessage?.(message, socket);
                }
                catch (error) {
                    logger.error({ error }, 'Error processing message');
                    reportError(error);
                }
            }, {
                ready,
                maxPendingPerClient: options.maxPendingPerClient,
                handlerTimeoutMs: options.handlerTimeoutMs,
                onTimeout: reportError,
                onReadyError: reportError,
            });
            this.queues.add(enqueue);
            socket.on('close', () => {
                enqueue.dispose();
                this.queues.delete(enqueue);
            });
            socket.on('message', (data) => enqueue(data.toString()));
        });
    }
    /**
     * Closes the WebSocket server
     */
    stop() {
        for (const queue of this.queues)
            queue.dispose();
        this.queues.clear();
        this.server.close();
    }
}
exports.NostrWSServer = NostrWSServer;
/**
 * Creates a new Nostr WebSocket server instance
 *
 * @param {NostrWSServerOptions} options - Server configuration options
 * @returns {NostrWSServer} The created server instance
 */
function createWSServer(options) {
    return new NostrWSServer(options);
}
