/**
 * @file Message queue implementation
 * @module core/queue
 */

import { NostrWSMessage, MessagePriority, QueueItem } from '../types/index.js';
import { silentLogger } from '../utils/logger.js';
import type { Logger } from '../types/logger.js';

/**
 * Message queue implementation for handling WebSocket messages
 */
export class MessageQueue {
  private readonly queue: QueueItem[] = [];
  private readonly logger: Logger;
  private processing = false;

  constructor(
    private readonly sender: (message: NostrWSMessage) => Promise<void>,
    private readonly options: {
      maxSize?: number;
      maxRetries?: number;
      retryDelay?: number;
      staleTimeout?: number;
      logger?: Logger;
    } = {}
  ) {
    this.logger = options.logger ?? silentLogger;
  }

  /**
   * Add a message to the queue
   */
  async enqueue(message: NostrWSMessage): Promise<void> {
    this.removeStale();
    const maxSize = this.options.maxSize ?? 100;
    if (maxSize > 0 && this.queue.length >= maxSize) {
      throw new Error('Queue is full');
    }

    // Store the original tuple verbatim — never destructure/rebuild it, or
    // valid NIP-01 messages with >2 elements (e.g. ["REQ", subId, filter]) get
    // corrupted into ["REQ", [subId, filter]].
    const [type, ...data] = message;
    const queueItem: QueueItem = {
      message,
      type,
      data: data.length === 1 ? data[0] : data,
      priority: MessagePriority.NORMAL,
      queuedAt: Date.now(),
      retryCount: 0
    };

    this.queue.push(queueItem);
    this.queue.sort((a, b) => 
      (a.priority === b.priority) ? 
        (a.queuedAt - b.queuedAt) : 
        (a.priority === MessagePriority.HIGH ? -1 : 1)
    );

    if (!this.processing) {
      this.processQueue().catch(error => {
        this.logger.error({ error }, 'Error processing queue');
      });
    }
  }

  /**
   * Process messages in the queue
   */
  private async processQueue(): Promise<void> {
    if (this.processing || this.queue.length === 0) {
      return;
    }

    this.processing = true;

    try {
      while (this.queue.length > 0) {
        const item = this.queue[0];
        // Send the original tuple verbatim, never a rebuilt [type, data].
        const message: NostrWSMessage = item.message;

        try {
          await this.sender(message);
          this.queue.shift();
        } catch (error) {
          this.logger.error({ error, message }, 'Failed to send message');

          if (
            this.options.maxRetries &&
            item.retryCount >= this.options.maxRetries
          ) {
            this.logger.warn(
              { message },
              'Max retries reached, removing message from queue'
            );
            this.queue.shift();
            continue;
          }

          item.retryCount++;
          await new Promise(resolve =>
            setTimeout(resolve, this.options.retryDelay || 1000)
          );
        }
      }
    } finally {
      this.processing = false;
    }

    this.removeStale();
  }

  /** Drop messages older than `staleTimeout` (reverse iteration keeps indexes valid). */
  private removeStale(): void {
    if (this.options.staleTimeout) {
      const now = Date.now();
      const staleTimeout = this.options.staleTimeout;
      for (let i = this.queue.length - 1; i >= 0; i--) {
        if (now - this.queue[i].queuedAt > staleTimeout) {
          this.logger.warn(
            { message: this.queue[i] },
            'Message is stale, removing from queue'
          );
          this.queue.splice(i, 1);
        }
      }
    }
  }

  /**
   * Get the current size of the queue
   */
  getSize(): number {
    return this.queue.length;
  }

  /**
   * Clear all messages from the queue
   */
  clear(): void {
    this.queue.length = 0;
  }
}
