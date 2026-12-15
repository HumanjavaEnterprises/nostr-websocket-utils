/**
 * Real NostrWSClient tests: drive the shipped client through an injected
 * socket factory. Asserts the exact NIP-01 frames sent, plus multi-relay failover.
 */
import { describe, it, expect } from 'vitest';
import type { NostrWSMessage } from '../types/messages.js';
import { NostrWSClient } from '../core/client.js';
import { ConnectionState } from '../types/messages.js';
import { FakeSocket } from './helpers/fake-socket.js';
import type { SocketFactory } from '../relay/types.js';

function autoFactory(sockets: FakeSocket[]): SocketFactory {
  // A URL containing 'fail' errors and closes; anything else opens on the next tick.
  return (url) => {
    const s = new FakeSocket(url);
    sockets.push(s);
    setTimeout(() => {
      if (url.includes('fail')) {
        s.serverError();
        s.serverClose();
      } else {
        s.serverOpen();
      }
    }, 0);
    return s;
  };
}

describe('NostrWSClient (real, injected socket)', () => {
  it('connects to the relay', async () => {
    const sockets: FakeSocket[] = [];
    const client = new NostrWSClient(['wss://relay.example.com'], { socketFactory: autoFactory(sockets) });
    await client.connect();
    expect(client.getConnectionState()).toBe(ConnectionState.CONNECTED);
    await client.disconnect();
  });

  it('sends an exact NIP-01 REQ frame verbatim', async () => {
    const sockets: FakeSocket[] = [];
    const client = new NostrWSClient(['wss://relay.example.com'], { socketFactory: autoFactory(sockets) });
    await client.connect();

    const req: NostrWSMessage = ['REQ', 'sub1', { kinds: [1] }] as NostrWSMessage;
    await client.sendMessage(req);

    expect(sockets[sockets.length - 1].sent).toContain('["REQ","sub1",{"kinds":[1]}]');
    await client.disconnect();
  });

  it('fails over to a healthy relay when the first is down', async () => {
    const sockets: FakeSocket[] = [];
    const client = new NostrWSClient(['wss://fail.example.com', 'wss://ok.example.com'], {
      socketFactory: autoFactory(sockets)
    });
    await client.connect();

    expect(client.getConnectionState()).toBe(ConnectionState.CONNECTED);
    expect(sockets.map((s) => s.url)).toEqual(['wss://fail.example.com', 'wss://ok.example.com']);
    await client.disconnect();
  });

  it('rejects connect when every relay is down', async () => {
    const sockets: FakeSocket[] = [];
    const client = new NostrWSClient(['wss://fail-a.example.com', 'wss://fail-b.example.com'], {
      socketFactory: autoFactory(sockets),
      retryAttempts: 0
    });
    await expect(client.connect()).rejects.toThrow();
    expect(client.getConnectionState()).toBe(ConnectionState.FAILED);
  });
});
