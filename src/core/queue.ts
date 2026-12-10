/**
 * @file Message queue implementation
 * @module core/queue
 *
 * A bounded outbound queue. It holds messages while the client is not
 * connected (the client pauses it) and flushes them once resumed. Send
 * failures are retried a bounded number of times; anything dropped (retries
 * exhausted, stale, or the queue cleared) is reported through `onDrop`.
 */

import { NostrWSMessage, MessagePriority, QueueItem } from '../types/index.js';
import { createLogger } from '../utils/logger.js';
import type { Logger } from '../utils/logger.js';

/** Default maximum number of queued messages. */
export const DEFAULT_QUEUE_SIZE = 1000;
/** Default number of retries for a message whose send threw. */
export const DEFAULT_MAX_RETRIES = 3;
/** Default delay between send retries (ms). */
export const DEFAULT_QUEUE_RETRY_DELAY = 1000;

export interface MessageQueueOptions {
  /** Maximum queued messages (default 1000). `enqueue` throws when full. */
  maxSize?: number;
  /** Retries per message after a failed send (default 3). */
  maxRetries?: number;
  /** Delay between send retries in ms (default 1000). */
  retryDelay?: number;
  /** Drop messages older than this many ms before sending them (default: never). */
  staleTimeout?: number;
  /** Start paused (default `false`). */
  paused?: boolean;
  /** Called for every message the queue drops without sending. */
  onDrop?: (message: NostrWSMessage, reason: string) => void;
  /** Logger (default: quiet console logger). */
  logger?: Logger;
}

/**
 * Message queue implementation for handling WebSocket messages
 */
export class MessageQueue {
  private readonly queue: QueueItem[] = [];
  private readonly logger: Logger;
  private readonly maxSize: number;
  private readonly maxRetries: number;
  private readonly retryDelay: number;
  private processing = false;
  private paused: boolean;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly sender: (message: NostrWSMessage) => Promise<void> | void,
    private readonly options: MessageQueueOptions = {}
  ) {
    this.logger = options.logger ?? createLogger('MessageQueue');
    this.maxSize = options.maxSize ?? DEFAULT_QUEUE_SIZE;
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.retryDelay = options.retryDelay ?? DEFAULT_QUEUE_RETRY_DELAY;
    this.paused = options.paused ?? false;
  }

  /**
   * Add a message to the queue. Throws if the queue is full.
   */
  async enqueue(message: NostrWSMessage): Promise<void> {
    if (this.queue.length >= this.maxSize) {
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

    this.kick();
  }

  /** Stop sending (messages stay queued). */
  pause(): void {
    this.paused = true;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  /** Resume sending and flush what is queued. */
  resume(): void {
    this.paused = false;
    this.kick();
  }

  /** Whether the queue is paused. */
  isPaused(): boolean {
    return this.paused;
  }

  private kick(): void {
    if (this.processing || this.paused || this.retryTimer) return;
    this.processQueue().catch(error => {
      this.logger.error({ error }, 'Error processing queue');
    });
  }

  private drop(item: QueueItem, reason: string): void {
    this.logger.warn({ type: item.type, reason }, 'Dropping queued message');
    this.options.onDrop?.(item.message, reason);
  }

  private remove(item: QueueItem): void {
    const index = this.queue.indexOf(item);
    if (index !== -1) this.queue.splice(index, 1);
  }

  private dropStale(): void {
    const staleTimeout = this.options.staleTimeout;
    if (!staleTimeout) return;
    const now = Date.now();
    // Reverse iteration so splicing does not skip items.
    for (let i = this.queue.length - 1; i >= 0; i--) {
      if (now - this.queue[i].queuedAt > staleTimeout) {
        const [item] = this.queue.splice(i, 1);
        this.drop(item, 'stale');
      }
    }
  }

  /**
   * Process messages in the queue until it is empty, paused, or a send fails
   * (a failure schedules one retry timer; it never spins).
   */
  private async processQueue(): Promise<void> {
    if (this.processing) return;
    this.processing = true;

    try {
      while (!this.paused && this.queue.length > 0) {
        this.dropStale();
        const item = this.queue[0];
        if (!item) break;

        try {
          // Send the original tuple verbatim, never a rebuilt [type, data].
          await this.sender(item.message);
          this.remove(item);
        } catch (error) {
          this.logger.debug({ error, type: item.type }, 'Failed to send message');
          if (!this.queue.includes(item)) continue; // cleared meanwhile
          if (item.retryCount >= this.maxRetries) {
            this.remove(item);
            this.drop(item, 'max retries reached');
            continue;
          }
          item.retryCount++;
          if (!this.paused) {
            this.retryTimer = setTimeout(() => {
              this.retryTimer = null;
              this.kick();
            }, this.retryDelay);
          }
          return;
        }
      }
    } finally {
      this.processing = false;
    }
  }

  /** Snapshot of the queued messages, in send order. */
  getMessages(): NostrWSMessage[] {
    return this.queue.map(item => item.message);
  }

  /**
   * Get the current size of the queue
   */
  getSize(): number {
    return this.queue.length;
  }

  /**
   * Clear all messages from the queue (each one is reported to `onDrop` with
   * `reason`) and cancel any pending retry.
   */
  clear(reason = 'cleared'): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    const dropped = this.queue.splice(0, this.queue.length);
    for (const item of dropped) this.drop(item, reason);
  }
}
