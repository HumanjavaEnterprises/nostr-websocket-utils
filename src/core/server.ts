/**
 * @file WebSocket server implementation
 * @module core/server
 */

import { WebSocket, WebSocketServer } from 'ws';
import { createLogger } from '../utils/logger.js';
import { createRateLimiter } from '../utils/rate-limiter.js';
import { NostrWSServerOptions, NostrWSServerSocket } from '../types/websocket.js';
import { NostrWSMessage } from '../types/messages.js';
import { RateLimiter } from '../utils/rate-limiter.js';
import { screenClientMessage, createClientFrameQueue, reply } from './server-guard.js';
import type { ClientFrameQueue } from './server-guard.js';
import { randomUUID } from 'node:crypto';

const logger = createLogger('NostrWSServer');

/**
 * NostrWSServer class for handling WebSocket connections
 */
export class NostrWSServer {
  private wss: WebSocketServer;
  private options: NostrWSServerOptions;
  private rateLimiter?: RateLimiter;
  private pingInterval?: NodeJS.Timeout;
  /** Live per-client frame queues, disposed on close and on stop(). */
  private queues = new Set<ClientFrameQueue>();

  constructor(options: NostrWSServerOptions) {
    this.options = {
      ...options,
      port: options.port ?? 8080,
      host: options.host || 'localhost',
      maxConnections: options.maxConnections || 1000,
      pingInterval: options.pingInterval || 30000,
      rateLimits: options.rateLimits
    };

    this.wss = new WebSocketServer({
      port: this.options.port,
      host: this.options.host,
      maxPayload: this.options.maxPayload || 65536, // 64KB default
    });

    this.setupServer();
    this.startPingInterval();

    if (this.options.rateLimits) {
      this.rateLimiter = createRateLimiter({
        EVENT: this.options.rateLimits
      }, logger);
    }
  }

  /**
   * Set up WebSocket server event handlers
   */
  private setupServer(): void {
    this.wss.on('connection', (ws: WebSocket) => {
      const socket = ws as NostrWSServerSocket;
      socket.clientId = randomUUID();
      socket.subscriptions = new Set();
      socket.isAlive = true;

      logger.info(`Client connected: ${socket.clientId}`);

      // The error listener goes first so no protocol error can go unhandled.
      socket.on('error', (error: Error) => {
        logger.error({ error, clientId: socket.clientId }, 'Client error');
        this.reportError(error, socket);
      });

      if (this.wss.clients.size > this.options.maxConnections!) {
        logger.warn(`Max connections (${this.options.maxConnections}) reached`);
        socket.close(1008, 'Max connections reached');
        return;
      }

      socket.on('close', () => {
        logger.info(`Client disconnected: ${socket.clientId}`);
        try {
          this.options.onClose?.(socket);
        } catch (error) {
          this.reportError(error, socket);
        }
      });

      socket.on('pong', () => {
        socket.isAlive = true;
      });

      // Rejections (and sync throws) are reported once by the queue.
      const ready = (async () => {
        await this.options.onConnection?.(socket);
      })();

      // Frames are processed one at a time, in order, with a bounded backlog,
      // after onConnection has settled.
      const enqueue = createClientFrameQueue(
        socket,
        async (rawMessage: string) => {
          try {
            await this.handleMessage(socket, rawMessage);
          } catch (error) {
            logger.error({ error }, 'Error processing message');
            this.reportError(error, socket);
          }
        },
        {
          ready,
          maxPendingPerClient: this.options.maxPendingPerClient,
          handlerTimeoutMs: this.options.handlerTimeoutMs,
          onTimeout: error => this.reportError(error, socket),
          onReadyError: error => this.reportError(error, socket),
        }
      );
      this.queues.add(enqueue);
      socket.on('close', () => {
        enqueue.dispose();
        this.queues.delete(enqueue);
      });
      socket.on('message', (data: Buffer) => enqueue(data.toString()));
    });
  }

  /** Report to onError; a throwing onError is only logged. */
  private reportError(error: unknown, socket: NostrWSServerSocket): void {
    try {
      this.options.onError?.(error instanceof Error ? error : new Error(String(error)), socket);
    } catch (e) {
      logger.error({ error: e }, 'onError handler threw');
    }
  }

  private async handleMessage(socket: NostrWSServerSocket, rawMessage: string) {
    try {
      // Parse, shape-check, verify and subscription-cap the frame; invalid
      // frames are answered here and never reach onMessage.
      const message: NostrWSMessage | null = await screenClientMessage(rawMessage, socket, this.options);
      if (!message) return;

      // Rate limiting check
      if (this.rateLimiter && await this.rateLimiter.shouldLimit(socket.clientId, message)) {
        logger.debug(`Rate limit exceeded for client ${socket.clientId}`);
        reply(socket, ['NOTICE', 'Rate limit exceeded'], this.options);
        return;
      }

      // Process message
      try {
        await this.options.onMessage?.(message, socket);
      } catch (error) {
        this.reportError(error, socket);
      }
    } catch (error) {
      this.reportError(error, socket);
    }
  }

  /**
   * Start ping interval to check client connections
   */
  private startPingInterval(): void {
    if (this.options.pingInterval) {
      this.pingInterval = setInterval(() => {
        this.wss.clients.forEach((socket: WebSocket) => {
          const nostrSocket = socket as NostrWSServerSocket;
          if (!nostrSocket.isAlive) {
            nostrSocket.terminate();
            return;
          }
          nostrSocket.isAlive = false;
          nostrSocket.ping();
        });
      }, this.options.pingInterval);
    }
  }

  /**
   * Stop the server and clean up resources
   */
  public stop(): void {
    for (const queue of this.queues) queue.dispose();
    this.queues.clear();
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
    }
    this.wss.clients.forEach((socket: WebSocket) => {
      const nostrSocket = socket as NostrWSServerSocket;
      if (nostrSocket.readyState === WebSocket.OPEN) {
        nostrSocket.close();
      }
    });
    this.wss.close();
  }
}
