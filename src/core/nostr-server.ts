import { WebSocketServer, WebSocket } from 'ws';
import { randomUUID } from 'node:crypto';
import { getLogger } from '../utils/logger.js';
import { screenClientMessage, createClientFrameQueue } from './server-guard.js';
import type { ClientFrameQueue } from './server-guard.js';
import { NostrWSServerSocket, NostrWSServerOptions, NostrWSServerMessage } from '../types/websocket.js';

const logger = getLogger('NostrWSServer');

/**
 * Represents a Nostr WebSocket server
 */
export class NostrWSServer {
  /**
   * The underlying WebSocket server instance
   */
  private server: WebSocketServer;

  /** Live per-client frame queues, disposed on close and on stop(). */
  private queues = new Set<ClientFrameQueue>();

  /**
   * Creates a new Nostr WebSocket server instance
   * 
   * @param {NostrWSServerOptions} options - Server configuration options
   */
  constructor(options: NostrWSServerOptions) {
    this.server = new WebSocketServer({
      port: options.port,
      host: options.host,
      maxPayload: options.maxPayload || 65536, // 64KB default
    });

    /**
     * Handles incoming WebSocket connections
     * 
     * @param {WebSocket} ws - The connected WebSocket client
     */
    this.server.on('connection', (ws: WebSocket) => {
      const socket = ws as NostrWSServerSocket;
      socket.clientId = randomUUID();
      socket.subscriptions = new Set();
      socket.isAlive = true;

      logger.info(`Client connected: ${socket.clientId}`);

      const reportError = (error: unknown) => {
        try {
          options.onError?.(error instanceof Error ? error : new Error(String(error)), socket);
        } catch (e) {
          logger.error({ error: e }, 'onError handler threw');
        }
      };

      // Attach every listener before running onConnection: a protocol error
      // (e.g. an oversize frame) during an async onConnection must reach the
      // 'error' listener instead of crashing the process, and early frames are
      // held (bounded) until onConnection settles.
      socket.on('error', (error: Error) => {
        logger.error({ error, clientId: socket.clientId }, 'Client error');
        reportError(error);
      });

      socket.on('close', () => {
        logger.info(`Client disconnected: ${socket.clientId}`);
        try {
          options.onClose?.(socket);
        } catch (error) {
          reportError(error);
        }
      });

      // Rejections (and sync throws) are reported once by the queue.
      const ready = (async () => {
        await options.onConnection?.(socket);
      })();

      // Frames are processed one at a time, in order, with a bounded backlog.
      const enqueue = createClientFrameQueue(
        socket,
        async (raw: string) => {
          try {
            // Shape-checked, signature-verified and subscription-capped; invalid
            // frames are answered here and never reach onMessage.
            const message = (await screenClientMessage(raw, socket, options)) as NostrWSServerMessage | null;
            if (!message) return;
            await options.onMessage?.(message, socket);
          } catch (error) {
            logger.error({ error }, 'Error processing message');
            reportError(error);
          }
        },
        {
          ready,
          maxPendingPerClient: options.maxPendingPerClient,
          handlerTimeoutMs: options.handlerTimeoutMs,
          onTimeout: reportError,
          onReadyError: reportError,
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

  /**
   * Closes the WebSocket server
   */
  public stop(): void {
    for (const queue of this.queues) queue.dispose();
    this.queues.clear();
    this.server.close();
  }
}

/**
 * Creates a new Nostr WebSocket server instance
 * 
 * @param {NostrWSServerOptions} options - Server configuration options
 * @returns {NostrWSServer} The created server instance
 */
export function createWSServer(options: NostrWSServerOptions): NostrWSServer {
  return new NostrWSServer(options);
}
