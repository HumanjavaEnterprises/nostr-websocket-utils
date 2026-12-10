/**
 * Regression tests for the checker's follow-up findings on 0.6.0
 * (check-nostr-websocket-utils.md F1, F2, F4-F8, F10-F13).
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import http from 'node:http';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { NostrWSClient } from '../core/client.js';
import { createWSServer } from '../core/nostr-server.js';
import { fetchJson } from '../utils/http.js';
import { verifyNIP05Identifier } from '../nips/nip-05.js';
import { ConnectionState } from '../types/messages.js';
import type { NostrWSMessage } from '../types/messages.js';
import type { RelayMessage } from '../core/relay-message.js';
import type { WebSocketConstructor } from '../types/websocket.js';
import { startRelayStub, signEvent, randomKey, sleep, waitFor, type RelayStub } from './helpers/relay-stub.js';

const quiet = { debug() {}, info() {}, warn() {}, error() {} };
const cleanups: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()!();
  vi.unstubAllGlobals();
});

async function stub(onConnection?: Parameters<typeof startRelayStub>[0]): Promise<RelayStub> {
  const s = await startRelayStub(onConnection);
  cleanups.push(() => s.close());
  return s;
}
function track(client: NostrWSClient) {
  cleanups.push(() => client.disconnect().catch(() => {}));
  return client;
}
const req = (id: string) => ['REQ', id, { kinds: [1] }] as NostrWSMessage;

describe('F1: HTTP body cap is enforced while streaming', () => {
  it('aborts a chunked body without content-length as soon as it passes maxBytes', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' }); // chunked, no length
      const chunk = ' '.repeat(64 * 1024);
      const timer = setInterval(() => res.write(chunk), 1);
      res.on('close', () => clearInterval(timer));
    });
    await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
    cleanups.push(() => {
      server.closeAllConnections();
      return new Promise<void>(r => server.close(() => r()));
    });
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    const started = Date.now();
    await expect(fetchJson(url, { maxBytes: 256 * 1024, timeoutMs: 5000 })).rejects.toThrow('too large');
    expect(Date.now() - started).toBeLessThan(2000);
  });
});

describe('F2: bounded reconnects against an accept-then-drop relay', () => {
  it('reaches FAILED after retryAttempts, and the first delay is retryDelay', async () => {
    const times: number[] = [];
    const relay = await stub(ws => {
      times.push(Date.now());
      setTimeout(() => ws.terminate(), 5);
    });
    const client = track(new NostrWSClient(relay.url, { retryAttempts: 3, retryDelay: 200, logger: quiet }));
    await client.connect();
    await waitFor(() => client.getConnectionState() === ConnectionState.FAILED, 6000);
    expect(relay.connectionsTotal()).toBe(4);
    // first reconnect ~retryDelay (+5 ms drop, +<=10% jitter), not 2x retryDelay
    expect(times[1] - times[0]).toBeLessThan(330);
  });

  it('C1: valid frames do not restore the budget (NOTICE-then-drop still reaches FAILED)', async () => {
    const times: number[] = [];
    const relay = await stub(ws => {
      times.push(Date.now());
      ws.send('["NOTICE","hi"]');
      setTimeout(() => ws.terminate(), 20);
    });
    const client = track(new NostrWSClient(relay.url, { retryAttempts: 3, retryDelay: 50, logger: quiet }));
    await client.connect();
    await waitFor(() => client.getConnectionState() === ConnectionState.FAILED, 4000);
    expect(relay.connectionsTotal()).toBe(4);
    // backoff grows: ~50, ~100, ~200 ms (+20 ms uptime each)
    expect(times[3] - times[2]).toBeGreaterThan(times[1] - times[0]);
  });

  it('restores the budget after stableConnectionMs of uptime', async () => {
    const relay = await stub(ws => setTimeout(() => ws.terminate(), 150));
    const client = track(
      new NostrWSClient(relay.url, { retryAttempts: 1, retryDelay: 10, stableConnectionMs: 50, logger: quiet })
    );
    await client.connect();
    await waitFor(() => relay.connectionsTotal() >= 4, 3000);
    expect(client.getConnectionState()).not.toBe(ConnectionState.FAILED);
  });
});

describe('F4: user callbacks cannot crash the process', () => {
  it('routes async onMessage rejections and throwing onError to safe handlers', async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (e: unknown) => unhandled.push(e);
    process.on('unhandledRejection', onUnhandled);
    cleanups.push(() => void process.off('unhandledRejection', onUnhandled));

    const relay = await stub(ws => {
      ws.send('["NOTICE","one"]');
      ws.send('["NOTICE","two"]');
    });
    const errors: string[] = [];
    let notices = 0;
    const client = track(
      new NostrWSClient(relay.url, {
        logger: quiet,
        onMessage: async () => {
          notices++;
          throw new Error('async boom');
        },
        onError: e => {
          errors.push(e.message);
          throw new Error('onError boom');
        },
      })
    );
    await client.connect();
    await waitFor(() => notices === 2 && errors.length === 2);
    await sleep(50);
    expect(errors).toEqual(['async boom', 'async boom']);
    expect(unhandled).toEqual([]);
  });
});

describe('F5/F6: disconnect() while connecting', () => {
  it('connect(); disconnect(); connect() ends CONNECTED', async () => {
    const relay = await stub();
    const client = track(new NostrWSClient(relay.url, { logger: quiet }));
    const first = client.connect();
    first.catch(() => {});
    await client.disconnect();
    await client.connect();
    expect(client.getConnectionState()).toBe(ConnectionState.CONNECTED);
    await expect(first).rejects.toThrow('aborted');
  });

  it('closes the in-flight socket immediately instead of waiting for connectionTimeout', async () => {
    let closed = false;
    const server = net.createServer(sock => {
      sock.resume();
      sock.on('close', () => {
        closed = true;
      });
    });
    await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
    cleanups.push(() => new Promise<void>(r => server.close(() => r())));
    const client = track(
      new NostrWSClient(`ws://127.0.0.1:${(server.address() as AddressInfo).port}`, {
        connectionTimeout: 30000,
        logger: quiet,
      })
    );
    const pending = client.connect();
    pending.catch(() => {});
    await sleep(50);
    await client.disconnect();
    await waitFor(() => closed, 1000);
    await expect(pending).rejects.toThrow('aborted');
  });
});

describe('F7: inbound limits', () => {
  it('drops frames over maxMessageBytes', async () => {
    const relay = await stub(ws => {
      ws.send(JSON.stringify(['NOTICE', 'x'.repeat(600 * 1024)]));
      ws.send('["NOTICE","small"]');
    });
    const got: RelayMessage[] = [];
    const invalid: string[] = [];
    const client = track(
      new NostrWSClient(relay.url, {
        logger: quiet,
        onMessage: m => got.push(m),
        onInvalidMessage: (_r, reason) => invalid.push(reason),
      })
    );
    await client.connect();
    await waitFor(() => got.length === 1 && invalid.length === 1);
    expect(got[0]).toEqual(['NOTICE', 'small']);
    expect(invalid[0]).toContain('maxMessageBytes');
  });

  it('bounds the verification backlog and reports overflow once per burst', async () => {
    const sk = randomKey();
    const events = Array.from({ length: 300 }, (_, i) => JSON.stringify(['EVENT', 's', signEvent(sk, { content: String(i) })]));
    const relay = await stub(ws =>
      ws.on('message', () => {
        // one TCP write so the frames arrive in a single burst
        (ws as unknown as { _socket: net.Socket })._socket.cork();
        events.forEach(e => ws.send(e));
        (ws as unknown as { _socket: net.Socket })._socket.uncork();
      })
    );
    let delivered = 0;
    const errors: string[] = [];
    const client = track(
      new NostrWSClient(relay.url, {
        logger: quiet,
        maxPendingVerifications: 10,
        onMessage: () => void delivered++,
        onError: e => errors.push(e.message),
      })
    );
    await client.connect();
    await client.sendMessage(req('s'));
    await sleep(800);
    expect(delivered).toBeGreaterThanOrEqual(10);
    expect(delivered).toBeLessThan(300);
    // reported once per burst (TCP may split the burst), never once per dropped frame
    const reports = errors.filter(m => m.includes('backlog full')).length;
    expect(reports).toBeGreaterThanOrEqual(1);
    expect(reports).toBeLessThanOrEqual(5);
    expect(300 - delivered).toBeGreaterThan(reports * 10);
  });
});

describe('F8: frames for subscriptions the client never opened', () => {
  it('drops them by default and delivers them with allowUnknownSubscriptions', async () => {
    const sk = randomKey();
    const relay = await stub(ws =>
      ws.on('message', () => {
        ws.send(JSON.stringify(['EVENT', 'neverOpened', signEvent(sk)]));
        ws.send('["EOSE","neverOpened"]');
        ws.send(JSON.stringify(['EVENT', 'mine', signEvent(sk)]));
        ws.send('["CLOSED","mine","done"]');
      })
    );
    for (const allow of [false, true]) {
      const got: RelayMessage[] = [];
      const invalid: string[] = [];
      const client = track(
        new NostrWSClient(relay.url, {
          logger: quiet,
          allowUnknownSubscriptions: allow,
          onMessage: m => got.push(m),
          onInvalidMessage: (_r, reason) => invalid.push(reason),
        })
      );
      await client.connect();
      await client.sendMessage(req('mine'));
      await waitFor(() => got.length + invalid.length === 4);
      if (allow) {
        expect(got.map(m => m[1])).toEqual(['neverOpened', 'neverOpened', 'mine', 'mine']);
      } else {
        expect(got.map(m => `${m[0]}:${m[1]}`)).toEqual(['EVENT:mine', 'CLOSED:mine']);
        expect(invalid).toEqual(['unknown subscription id', 'unknown subscription id']);
        expect(client.getSubscriptions()).toEqual([]); // CLOSED untracked it
      }
      await client.disconnect();
    }
  });
});

describe('F11: NIP-05 numeric and non-ASCII hosts', () => {
  it('rejects hosts the URL parser would read as an IPv4 number, and non-ASCII', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    for (const id of ['bob@0x7f.1', 'bob@example.123', 'bob@a.0x', 'bob@Kexample.com', 'bİob@example.com']) {
      const r = await verifyNIP05Identifier(id, 'a'.repeat(64), quiet);
      expect(r.valid, id).toBe(false);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('F12: late open after a timeout', () => {
  it('a socket that ignores close() and opens late never becomes the live connection', async () => {
    const sockets: FakeSocket[] = [];
    class FakeSocket {
      readyState = 0;
      private listeners: Record<string, Array<(e: unknown) => void>> = {};
      constructor() {
        sockets.push(this);
        setTimeout(() => {
          this.readyState = 1;
          this.emit('open', {});
          this.emit('message', { data: '["NOTICE","stale"]' });
        }, 150);
      }
      send() {}
      close() {} // ignores close, like a misbehaving implementation
      addEventListener(type: string, cb: (e: unknown) => void) {
        (this.listeners[type] ??= []).push(cb);
      }
      emit(type: string, e: unknown) {
        (this.listeners[type] ?? []).forEach(cb => cb(e));
      }
    }
    const got: unknown[] = [];
    const client = track(
      new NostrWSClient('ws://fake.invalid', {
        WebSocket: FakeSocket as unknown as WebSocketConstructor,
        connectionTimeout: 50,
        logger: quiet,
        onMessage: m => got.push(m),
      })
    );
    await expect(client.connect()).rejects.toThrow('Connection timeout');
    await sleep(300);
    expect(sockets).toHaveLength(1);
    expect(client.getConnectionState()).toBe(ConnectionState.FAILED);
    expect(got).toEqual([]);
  });
});

describe('F10: server helper screens client frames', () => {
  async function startServer(opts: Record<string, unknown> = {}) {
    const received: unknown[] = [];
    const server = createWSServer({ port: 0, host: '127.0.0.1', onMessage: m => void received.push(m), ...opts });
    const wss = (server as unknown as { server: { address(): AddressInfo; once(e: string, cb: () => void): void } }).server;
    await new Promise<void>(r => wss.once('listening', () => r()));
    cleanups.push(() => server.stop());
    const ws = new WebSocket(`ws://127.0.0.1:${wss.address().port}`);
    const replies: unknown[] = [];
    ws.on('message', d => replies.push(JSON.parse(String(d))));
    await new Promise(r => ws.once('open', r));
    cleanups.push(() => ws.terminate());
    return { ws, received, replies };
  }

  it('drops malformed and forged frames before onMessage and caps subscriptions', async () => {
    const { ws, received, replies } = await startServer({ maxSubscriptionsPerClient: 2 });
    const sk = randomKey();
    const good = signEvent(sk);
    const forged = { ...signEvent(sk), content: 'forged' };
    ws.send('{"not":"array"}');
    ws.send('["toString"]');
    ws.send(JSON.stringify(['EVENT', forged]));
    ws.send(JSON.stringify(['EVENT', good]));
    ws.send(JSON.stringify(['REQ', 'a', {}]));
    ws.send(JSON.stringify(['REQ', 'b', {}]));
    ws.send(JSON.stringify(['REQ', 'c', {}]));
    ws.send(JSON.stringify(['CLOSE', 'a']));
    ws.send(JSON.stringify(['REQ', 'c', {}]));
    await waitFor(() => received.length === 5 && replies.length === 4);
    expect((received as unknown[][]).map(m => m[0])).toEqual(['EVENT', 'REQ', 'REQ', 'CLOSE', 'REQ']);
    // replies to async-verified frames may interleave, so compare as a set
    expect(replies.map(r => JSON.stringify(r)).sort()).toEqual(
      [
        ['NOTICE', 'invalid: malformed message'],
        ['NOTICE', 'invalid: malformed message'],
        ['OK', forged.id, false, 'invalid: bad event id or signature'],
        ['CLOSED', 'c', 'error: too many subscriptions (max 2)'],
      ]
        .map(r => JSON.stringify(r))
        .sort()
    );
  });

  it('verifyEvents: false passes a forged event through', async () => {
    const { ws, received } = await startServer({ verifyEvents: false });
    ws.send(JSON.stringify(['EVENT', { ...signEvent(randomKey()), content: 'forged' }]));
    await waitFor(() => received.length === 1);
  });
});
