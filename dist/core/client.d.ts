/**
 * @file NostrWSClient: single-active-relay client with failover.
 * A thin wrapper over {@link RelayConnection}; for new code prefer
 * {@link RelayPool} (subscribe / publish with OK results).
 * @module core/client
 */
import { ConnectionState, type NostrWSMessage } from '../types/messages.js';
import type { NostrWSClientOptions } from '../types/client.js';
/**
 * NostrWSClient handles a WebSocket connection to one of several Nostr relays,
 * failing over between them. REQ subscriptions sent through `sendMessage` are
 * re-sent after a reconnect; CLOSE removes them.
 */
export declare class NostrWSClient {
    private readonly relayUrls;
    private readonly options;
    private conn;
    private readonly logger;
    private connectionState;
    private reconnectAttempts;
    private rotation;
    private reconnectTimeout;
    private readonly buffer;
    private readonly subs;
    constructor(relayUrls: string[], options?: NostrWSClientOptions);
    /**
     * Connect to the first reachable relay.
     */
    connect(): Promise<void>;
    private connectTo;
    /**
     * Disconnect from the relay. Pending reconnects are cancelled.
     */
    disconnect(): Promise<void>;
    /**
     * Send a raw NIP-01 message. Held (bounded by `queueSize`) while
     * reconnecting and sent once connected.
     */
    sendMessage(message: NostrWSMessage): Promise<void>;
    private handleDisconnect;
    private setState;
    /**
     * Get the current connection state
     */
    getConnectionState(): ConnectionState;
}
