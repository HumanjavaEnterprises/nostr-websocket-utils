/**
 * Regression tests for the round-2 check (check2-nostr-websocket-utils.md
 * S1-S3, C2, N3, N4).
 */
import { describe, it, expect, afterEach } from 'vitest';
import net from 'node:net';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { NostrWSClient } from '../core/client.js';
import { createWSServer } from '../core/nostr-server.js';
import { NostrWSServer as FullServer } from '../core/server.js';
import { ConnectionState } from '../types/messages.js';
import type { NostrWSMessage } from '../types/messages.js';
import type { NostrWSServerOptions } from '../types/websocket.js';
import { startRelayStub, signEvent, randomKey, sleep, waitFor } from './helpers/relay-stub.js';

const quiet = { debug() {}, info() {}, warn() {}, error() {} };
const cleanups: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()!();
});

type ServerKind = 'createServer' | 'NostrWSServer';

async function startServer(kind: ServerKind, opts: Partial<NostrWSServerOptions> = {}) {
  const base = { port: 0, host: '127.0.0.1', ...opts } as NostrWSServerOptions;
  if (kind === 'createServer') {
    const server = createWSServer(base);
    const wss = (server as unknown as { server: { address(): AddressInfo; once(e: string, cb: () => void): void } }).server;
    await new Promise<void>(r => wss.once('listening', () => r()));
    cleanups.push(() => server.stop());
    return wss.address().port;
  }
  const server = new FullServer({ pingInterval: 0, ...base });
  const wss = (server as unknown as { wss: { address(): AddressInfo; once(e: string, cb: () => void): void } }).wss;
  await new Promise<void>(r => wss.once('listening', () => r()));
  cleanups.push(() => server.stop());
  return wss.address().port;
}

async function client(port: number) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  const replies: unknown[] = [];
  ws.on('message', d => replies.push(JSON.parse(String(d))));
  ws.on('error', () => {});
  await new Promise(r => ws.once('open', r));
  cleanups.push(() => ws.terminate());
  return { ws, replies };
}

/** A masked client text frame (payload < 126 bytes). */
function textFrame(payload: string): Buffer {
  const data = Buffer.from(payload);
  const mask = randomBytes(4);
  const out = Buffer.alloc(6 + data.length);
  out[0] = 0x81;
  out[1] = 0x80 | data.length;
  mask.copy(out, 2);
  for (let i = 0; i < data.length; i++) out[6 + i] = data[i] ^ mask[i % 4];
  return out;
}

for (const kind of ['createServer', 'NostrWSServer'] as const) {
  describe(`S1 (${kind}): a client that never reads is terminated`, () => {
    it('destroys the socket once unsent data passes maxBufferedBytes', async () => {
      let closedOnServer = false;
      // pending cap raised so only the bufferedAmount guard can close this client
      const port = await startServer(kind, {
        maxBufferedBytes: 64 * 1024,
        maxPendingPerClient: 1e9,
        // the first REQ makes the server queue more than the kernel buffers hold
        onMessage: (msg, socket) => {
          if (msg[0] === 'REQ') socket.send('y'.repeat(24 * 1024 * 1024));
        },
        onClose: () => {
          closedOnServer = true;
        },
      });
      const sock = net.connect(port, '127.0.0.1');
      cleanups.push(() => void sock.destroy());
      sock.on('error', () => {});
      await new Promise(r => sock.once('connect', r));
      sock.write(
        'GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
          `Sec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`
      );
      await new Promise(r => sock.once('data', r)); // 101 Switching Protocols
      sock.pause(); // never read again
      const rssBefore = process.memoryUsage().rss;
      sock.write(textFrame(JSON.stringify(['REQ', 'big', {}])));
      const end = Date.now() + 5000;
      // paced junk frames: each one makes the library reply with a NOTICE,
      // which finds bufferedAmount over the limit
      while (!closedOnServer && Date.now() < end && !sock.destroyed) {
        sock.write(textFrame('x'));
        await sleep(10);
      }
      await waitFor(() => closedOnServer, 2000);
      expect(process.memoryUsage().rss - rssBefore).toBeLessThan(200 * 1024 * 1024);
    }, 15000);
  });

  describe(`S2 (${kind}): a bad-signature flood does not starve other clients`, () => {
    it('keeps the victim responsive while one client floods bad-signature EVENTs', async () => {
      const port = await startServer(kind, {
        maxVerificationFailures: 1e9,
        maxPendingPerClient: 1e9, // the flood is never cut off; only the yield keeps the victim served
        // frames wait for this, so the whole flood is queued before it is processed
        onConnection: () => sleep(200),
        onMessage: (msg, socket) => {
          if (msg[0] === 'REQ') socket.send(JSON.stringify(['EOSE', msg[1]]));
        },
      });
      const victim = await client(port);
      await sleep(250);
      const flooder = await client(port);
      // correct id, signature of another event: forces a full schnorr verify each time
      const sk = randomKey();
      const bad = JSON.stringify(['EVENT', { ...signEvent(sk, { content: 'a' }), sig: signEvent(sk, { content: 'b' }).sig }]);
      const stamps: number[] = [];
      victim.ws.on('message', () => stamps.push(Date.now()));
      for (let i = 0; i < 2000; i++) flooder.ws.send(bad);
      // ping through the window in which the flooder's queue is drained; server
      // and test share one event loop, so a stall shows up as a gap in replies
      let sent = 0;
      while (sent < 60) {
        victim.ws.send(JSON.stringify(['REQ', `v${sent}`, {}]));
        victim.ws.send(JSON.stringify(['CLOSE', `v${sent++}`]));
        await sleep(10);
      }
      await waitFor(() => stamps.length === sent, 10000);
      let maxGap = 0;
      for (let i = 1; i < stamps.length; i++) maxGap = Math.max(maxGap, stamps[i] - stamps[i - 1]);
      expect(maxGap).toBeLessThan(300);
    }, 20000);

    it('closes a client with 1008 after maxVerificationFailures', async () => {
      const port = await startServer(kind, { maxVerificationFailures: 5 });
      const flooder = await client(port);
      const code = new Promise<number>(r => flooder.ws.once('close', c => r(c)));
      const bad = JSON.stringify(['EVENT', { ...signEvent(randomKey()), content: 'forged' }]);
      for (let i = 0; i < 50; i++) flooder.ws.send(bad);
      expect(await code).toBe(1008);
    });
  });

  describe(`F3 (${kind}): onConnection is bounded by handlerTimeoutMs`, () => {
    it('a never-settling onConnection is reported and frames are processed anyway', async () => {
      const errors: string[] = [];
      const port = await startServer(kind, {
        handlerTimeoutMs: 100,
        onConnection: () => new Promise<void>(() => {}), // never settles
        onError: e => errors.push(e instanceof Error ? e.message : String(e)),
        onMessage: (msg, socket) => {
          if (msg[0] === 'REQ') socket.send(JSON.stringify(['EOSE', msg[1]]));
        },
      });
      const c = await client(port);
      c.ws.send(JSON.stringify(['REQ', 'after-hang', {}]));
      await waitFor(() => c.replies.length === 1, 2000);
      expect(c.replies[0]).toEqual(['EOSE', 'after-hang']);
      expect(errors.some(m => /onConnection timed out/.test(m))).toBe(true);
    });
  });

  describe(`N3/N4 (${kind}): pending cap and handler timeout`, () => {
    it('closes a client with 1008 when its backlog passes maxPendingPerClient', async () => {
      const port = await startServer(kind, {
        maxPendingPerClient: 5,
        onMessage: () => new Promise<void>(() => {}), // hangs
      });
      const c = await client(port);
      const code = new Promise<number>(r => c.ws.once('close', cc => r(cc)));
      for (let i = 0; i < 20; i++) c.ws.send(JSON.stringify(['REQ', `s${i}`, {}]));
      expect(await code).toBe(1008);
    });

    it('a hung onMessage times out, is reported, and the queue moves on', async () => {
      const errors: string[] = [];
      let calls = 0;
      const port = await startServer(kind, {
        handlerTimeoutMs: 100,
        onError: e => void errors.push(e.message),
        onMessage: (msg, socket) => {
          calls++;
          if (calls === 1) return new Promise<void>(() => {}) as unknown as void;
          socket.send(JSON.stringify(['EOSE', msg[1]]));
        },
      });
      const c = await client(port);
      c.ws.send(JSON.stringify(['REQ', 'hang', {}]));
      c.ws.send(JSON.stringify(['REQ', 'next', {}]));
      await waitFor(() => c.replies.length === 1, 2000);
      expect(c.replies[0]).toEqual(['EOSE', 'next']);
      expect(errors.some(m => m.includes('timed out'))).toBe(true);
    });
  });
}

describe('S3: createServer with a slow async onConnection', () => {
  it('survives a protocol error during onConnection and answers early frames', async () => {
    const errors: string[] = [];
    const port = await startServer('createServer', {
      onConnection: () => sleep(300),
      onError: e => void errors.push(e.message),
      onMessage: (msg, socket) => {
        if (msg[0] === 'REQ') socket.send(JSON.stringify(['EOSE', msg[1]]));
      },
    });
    const early = await client(port);
    early.ws.send(JSON.stringify(['REQ', 'early', {}]));

    const big = await client(port);
    const closed = new Promise(r => big.ws.once('close', r));
    big.ws.send('x'.repeat(70 * 1024)); // over the 64 KB maxPayload
    await closed;

    await waitFor(() => early.replies.length === 1, 2000);
    expect(early.replies[0]).toEqual(['EOSE', 'early']);
    expect(errors.some(m => /payload/i.test(m))).toBe(true);
  });
});

describe('C2: tracked subscription ids', () => {
  it('drops ids the relay forgot on an unexpected reconnect, keeps queued REQs', async () => {
    let conn = 0;
    const relay = await startRelayStub(ws => {
      conn++;
      if (conn === 1) setTimeout(() => ws.terminate(), 100);
    });
    cleanups.push(() => relay.close());
    const c = new NostrWSClient(relay.url, { retryAttempts: 3, retryDelay: 100, logger: quiet });
    cleanups.push(() => c.disconnect());
    await c.connect();
    await c.sendMessage(['REQ', 'old', {}] as NostrWSMessage);
    await waitFor(() => c.getConnectionState() === ConnectionState.RECONNECTING);
    await c.sendMessage(['REQ', 'during-reconnect', {}] as NostrWSMessage);
    expect(c.getSubscriptions()).toEqual(['during-reconnect']);
    await waitFor(() => c.getConnectionState() === ConnectionState.CONNECTED);
    expect(c.getSubscriptions()).toEqual(['during-reconnect']);
  });

  it('connect(); sendMessage(REQ); disconnect() leaves nothing tracked', async () => {
    const relay = await startRelayStub();
    cleanups.push(() => relay.close());
    const c = new NostrWSClient(relay.url, { logger: quiet });
    const connecting = c.connect();
    connecting.catch(() => {});
    const sending = c.sendMessage(['REQ', 'race', {}] as NostrWSMessage);
    await c.disconnect();
    await sending.catch(() => {});
    expect(c.getSubscriptions()).toEqual([]);
  });
});
