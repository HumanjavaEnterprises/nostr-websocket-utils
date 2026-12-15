/**
 * @file Message queue implementation
 * @module core/queue
 */
import { NostrWSMessage } from '../types/index.js';
import type { Logger } from '../types/logger.js';
/**
 * Message queue implementation for handling WebSocket messages
 */
export declare class MessageQueue {
    private readonly sender;
    private readonly options;
    private readonly queue;
    private readonly logger;
    private processing;
    constructor(sender: (message: NostrWSMessage) => Promise<void>, options?: {
        maxSize?: number;
        maxRetries?: number;
        retryDelay?: number;
        staleTimeout?: number;
        logger?: Logger;
    });
    /**
     * Add a message to the queue
     */
    enqueue(message: NostrWSMessage): Promise<void>;
    /**
     * Process messages in the queue
     */
    private processQueue;
    /** Drop messages older than `staleTimeout` (reverse iteration keeps indexes valid). */
    private removeStale;
    /**
     * Get the current size of the queue
     */
    getSize(): number;
    /**
     * Clear all messages from the queue
     */
    clear(): void;
}
