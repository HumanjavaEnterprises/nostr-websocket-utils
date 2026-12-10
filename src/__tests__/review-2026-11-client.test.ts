/**
 * Regression tests for the 2026-11-10 review of nostr-websocket-utils
 * (transport.md W2, W3, W4, W7, W8). They drive the real client against a
 * local `ws` relay stub on 127.0.0.1.
 */
import { describe, it, expect, afterEach } from 'vitest';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { NostrWSClient } from '../core/client.js';
import { ConnectionState } from '../types/messages.js';
import type { RelayMessage } from '../core/relay-message.js';
import type { NostrWSMessage } from '../types/messages.js';
import { startRelayStub, signEvent, randomKey, sleep, waitFor, type RelayStub } from './helpers/relay-stub.js';

const quiet = { debug() {}, info() {}, warn() {}, error() {} };
const cleanups: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()!();
});

async function stub(onConnection?: Parameters<typeof startRelayStub>[0], opts?: Record<string, unknown>): Promise<RelayStub> {
  const s = await startRelayStub(onConnection, opts);
  cleanups.push(() => s.close());
  return s;
}

function track(client: NostrWSClient) {
  cleanups.push(() => client.disconnect());
  return client;
}

describe('W2: disconnect() stays disconnected', () => {
  it('does not auto-reconnect after an intentional disconnect', async () => {
    const relay = await stub();
    const client = track(new NostrWSClient([relay.url], { retryAttempts: 3, retryDelay: 20, logger: quiet }));
    await client.connect();
    await client.disconnect();
    expect(client.getConnectionState()).toBe(ConnectionState.DISCONNECTED);
    await sleep(400);
    expect(client.getConnectionState()).toBe(ConnectionState.DISCONNECTED);
    expect(relay.connectionsTotal()).toBe(1);
  });

  it('disconnect() during a pending reconnect cancels it', async () => {
    const relay = await stub();
    const client = track(new NostrWSClient([relay.url], { retryAttempts: 3, retryDelay: 100, logger: quiet }));
    await client.connect();
    relay.dropAll();
    await waitFor(() => client.getConnectionState() === ConnectionState.RECONNECTING);
    await client.disconnect();
    await sleep(500);
    expect(client.getConnectionState()).toBe(ConnectionState.DISCONNECTED);
    expect(relay.connectionsTotal()).toBe(1);
  });

  it('still reconnects after an unexpected drop', async () => {
    const relay = await stub();
    const client = track(new NostrWSClient([relay.url], { retryAttempts: 3, retryDelay: 10, logger: quiet }));
    await client.connect();
    relay.dropAll();
    await waitFor(() => relay.connectionsTotal() === 2 && client.getConnectionState() === ConnectionState.CONNECTED);
  });
});

describe('W3: bounded send queue and retries', () => {
  it('clears the queue and stops retrying once the client is FAILED', async () => {
    const relay = await stub();
    const errors: string[] = [];
    const client = track(
      new NostrWSClient([relay.url], {
        retryAttempts: 1,
        retryDelay: 50,
        queueRetryDelay: 10,
        logger: quiet,
        onError: e => errors.push(e.message),
      })
    );
    await client.connect();
    await relay.close(); // relay goes away for good
    await waitFor(() => client.getConnectionState() === ConnectionState.RECONNECTING);
    await client.sendMessage(['REQ', 's', { kinds: [1] }] as NostrWSMessage);
    expect(client.getQueueSize()).toBe(1);
    await waitFor(() => client.getConnectionState() === ConnectionState.FAILED, 3000);
    expect(client.getQueueSize()).toBe(0);
    expect(errors.some(m => m.includes('dropped: client failed'))).toBe(true);
    await expect(client.sendMessage(['CLOSE', 's'] as NostrWSMessage)).rejects.toThrow('Not connected');
  });

  it('has a default queue bound (1000) and default retry bound (3)', async () => {
    const { MessageQueue } = await import('../core/queue.js');
    let sends = 0;
    const dropped: string[] = [];
    const q = new MessageQueue(
      () => {
        sends++;
        throw new Error('boom');
      },
      { retryDelay: 5, onDrop: (_m, reason) => dropped.push(reason), logger: quiet }
    );
    await q.enqueue(['CLOSE', 'a'] as NostrWSMessage);
    await waitFor(() => q.getSize() === 0, 2000);
    expect(sends).toBe(4); // 1 try + 3 retries
    expect(dropped).toEqual(['max retries reached']);

    const paused = new MessageQueue(() => {}, { paused: true, logger: quiet });
    for (let i = 0; i < 1000; i++) await paused.enqueue(['CLOSE', String(i)] as NostrWSMessage);
    await expect(paused.enqueue(['CLOSE', 'x'] as NostrWSMessage)).rejects.toThrow('Queue is full');
  });

  it('holds messages while connecting and flushes them on open, verbatim', async () => {
    const relay = await stub();
    const client = track(new NostrWSClient(relay.url, { logger: quiet }));
    const connecting = client.connect();
    await client.sendMessage(['REQ', 'sub1', { kinds: [1] }] as NostrWSMessage);
    await connecting;
    await waitFor(() => relay.received.length === 1);
    expect(relay.received[0]).toBe('["REQ","sub1",{"kinds":[1]}]');
  });
});

describe('W4: inbound relay frames are validated before onMessage', () => {
  it('delivers only valid, verified frames, parsed', async () => {
    const sk = randomKey();
    const good = signEvent(sk, { content: 'good' });
    const forged = { ...signEvent(sk, { content: 'x' }), content: 'FORGED' };
    const frames = [
      '["EVENT","s",{"bogus":1}]',
      '{"not":"array"}',
      'not json',
      '["toString"]',
      '["__proto__"]',
      JSON.stringify(['EVENT', 's', forged]),
      JSON.stringify(['EVENT', 7, good]),
      '["AUTH",{"x":1}]',
      '["OK","nothex",true,""]',
      JSON.stringify(['EVENT', 's', good]),
      '["EOSE","s"]',
      '["NOTICE","hi"]',
      '["CLOSED","s","error: nope"]',
      '["AUTH","challenge-1"]',
      `["OK","${good.id}",true,""]`,
      '["COUNT","s",{"count":3}]',
    ];
    const relay = await stub(ws =>
      ws.on('message', d => {
        if (String(d).startsWith('["REQ"')) frames.forEach(f => ws.send(f));
      })
    );
    const got: RelayMessage[] = [];
    const invalid: string[] = [];
    const client = track(
      new NostrWSClient([relay.url], {
        logger: quiet,
        onMessage: m => got.push(m),
        onInvalidMessage: (_raw, reason) => invalid.push(reason),
      })
    );
    await client.connect();
    await client.sendMessage(['COUNT', 's', { kinds: [1] }] as NostrWSMessage);
    await client.sendMessage(['REQ', 's', { kinds: [1] }] as NostrWSMessage);
    await waitFor(() => got.length + invalid.length === frames.length);
    expect(invalid).toHaveLength(9);
    expect(got.map(m => m[0])).toEqual(['EVENT', 'EOSE', 'NOTICE', 'CLOSED', 'AUTH', 'OK', 'COUNT']);
    expect(Array.isArray(got[0])).toBe(true);
    expect((got[0] as [string, string, { content: string }])[2].content).toBe('good');
    expect(got.some(m => m[0] === 'EVENT' && (m[2] as { content: string }).content === 'FORGED')).toBe(false);
  });

  it('verifyEvents: false skips signature verification but still checks shape', async () => {
    const sk = randomKey();
    const forged = { ...signEvent(sk), content: 'FORGED' };
    const relay = await stub(ws =>
      ws.on('message', () => {
        ws.send(JSON.stringify(['EVENT', 's', forged]));
        ws.send('["EVENT","s",{"bogus":1}]');
      })
    );
    const got: RelayMessage[] = [];
    const invalid: string[] = [];
    const client = track(
      new NostrWSClient([relay.url], {
        logger: quiet,
        verifyEvents: false,
        onMessage: m => got.push(m),
        onInvalidMessage: (_r, reason) => invalid.push(reason),
      })
    );
    await client.connect();
    await client.sendMessage(['REQ', 's', { kinds: [1] }] as NostrWSMessage);
    await waitFor(() => got.length + invalid.length === 2);
    expect(got).toHaveLength(1);
    expect(invalid).toHaveLength(1);
  });
});

describe('W7: constructor accepts a single relay URL string', () => {
  it('connects with new NostrWSClient(url)', async () => {
    const relay = await stub();
    const client = track(new NostrWSClient(relay.url, { logger: quiet }));
    await client.connect();
    expect(client.getConnectionState()).toBe(ConnectionState.CONNECTED);
  });

  it('rejects an empty relay list up front', () => {
    expect(() => new NostrWSClient([], {})).toThrow(TypeError);
  });
});

describe('W8: connection timeout', () => {
  it('a socket that opens after the timeout never becomes the live connection', async () => {
    // The stub delays the handshake past the client's connectionTimeout.
    const relay = await stub(undefined, {
      verifyClient: (_info: unknown, cb: (ok: boolean) => void) => setTimeout(() => cb(true), 300),
    });
    const client = track(new NostrWSClient([relay.url], { connectionTimeout: 100, logger: quiet }));
    await expect(client.connect()).rejects.toThrow('Connection timeout');
    await sleep(600);
    expect(client.getConnectionState()).toBe(ConnectionState.FAILED);
    // The abandoned socket was closed by the client.
    expect(relay.wss.clients.size).toBe(0);
  });

  it('terminates the socket on timeout (server sees the TCP connection close)', async () => {
    let closed = false;
    const server = net.createServer(sock => {
      sock.resume(); // read so the FIN is observed
      sock.on('close', () => {
        closed = true;
      });
    }); // accepts TCP, never answers the HTTP upgrade
    await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
    cleanups.push(() => new Promise<void>(r => server.close(() => r())));
    const port = (server.address() as AddressInfo).port;
    const client = track(new NostrWSClient([`ws://127.0.0.1:${port}`], { connectionTimeout: 100, logger: quiet }));
    await expect(client.connect()).rejects.toThrow('Connection timeout');
    await waitFor(() => closed, 1000);
  });

  it('keeps a single reconnect timer across failover (bounded attempts)', async () => {
    let accepted = 0;
    const server = net.createServer(sock => {
      accepted++;
      sock.destroy();
    });
    await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
    cleanups.push(() => new Promise<void>(r => server.close(() => r())));
    const url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const client = track(new NostrWSClient([url, url], { retryAttempts: 2, retryDelay: 10, logger: quiet }));
    await expect(client.connect()).rejects.toThrow();
    await waitFor(() => client.getConnectionState() === ConnectionState.FAILED, 3000);
    await sleep(300);
    // initial pass + 2 reconnect passes, 2 URLs each
    expect(accepted).toBe(6);
  });
});
