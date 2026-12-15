/**
 * @file Logger type definitions
 * @module types/logger
 */
/**
 * Minimal logger interface. Compatible with pino, console-style loggers and
 * anything with these four methods. The library default is silent.
 */
export type LogFn = (objOrMsg: unknown, msg?: string) => void;
export interface Logger {
    debug: LogFn;
    info: LogFn;
    warn: LogFn;
    error: LogFn;
}
/**
 * WebSocket context for logging
 */
export interface WebSocketLogContext {
    clientId?: string;
    url?: string;
    messageId?: string;
    [key: string]: unknown;
}
/**
 * Extended logger interface with WebSocket-specific methods
 */
export interface NostrWSLogger extends Logger {
    /**
     * Log WebSocket connection event
     */
    wsConnect(context: WebSocketLogContext): void;
    /**
     * Log WebSocket disconnection event
     */
    wsDisconnect(context: WebSocketLogContext): void;
    /**
     * Log WebSocket message event
     */
    wsMessage(context: WebSocketLogContext): void;
    /**
     * Log WebSocket error event
     */
    wsError(error: Error, context: WebSocketLogContext): void;
    /**
     * Log WebSocket metrics
     */
    wsMetrics(metrics: Record<string, unknown>, context: WebSocketLogContext): void;
}
