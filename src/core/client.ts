/**
 * @file Node.js Nostr relay client
 * @module core/client
 *
 * The Node entry's client: the platform-neutral client with the `ws` package
 * as its default WebSocket implementation (Node 20 has no global WebSocket).
 */

import WebSocket from 'ws';
import { NostrWSClient as BaseNostrWSClient } from './client-base.js';
import type { WebSocketConstructor } from '../types/websocket.js';

/**
 * NostrWSClient handles WebSocket connections to Nostr relays.
 * Uses the `ws` package unless `options.WebSocket` is given. With `ws`, frames
 * larger than 4x `maxMessageBytes` close the connection instead of being buffered.
 */
export class NostrWSClient extends BaseNostrWSClient {
  protected override getWebSocketImpl(): WebSocketConstructor {
    if (this.options.WebSocket) return this.options.WebSocket;
    const maxPayload = this.maxMessageBytes * 4;
    return class extends WebSocket {
      constructor(url: string) {
        super(url, { maxPayload });
      }
    } as unknown as WebSocketConstructor;
  }
}
