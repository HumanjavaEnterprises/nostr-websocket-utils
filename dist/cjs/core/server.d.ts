/**
 * @file WebSocket server implementation
 * @module core/server
 */
import { NostrWSServerOptions } from '../types/websocket.js';
/**
 * NostrWSServer class for handling WebSocket connections
 */
export declare class NostrWSServer {
    private wss;
    private options;
    private rateLimiter?;
    private pingInterval?;
    /** Live per-client frame queues, disposed on close and on stop(). */
    private queues;
    constructor(options: NostrWSServerOptions);
    /**
     * Set up WebSocket server event handlers
     */
    private setupServer;
    /** Report to onError; a throwing onError is only logged. */
    private reportError;
    private handleMessage;
    /**
     * Start ping interval to check client connections
     */
    private startPingInterval;
    /**
     * Stop the server and clean up resources
     */
    stop(): void;
}
