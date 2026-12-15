/**
 * Server defences, run against both servers (NostrWSServer and createServer)
 * on real `ws` sockets. Each flood test raises every limit except the defence
 * it names, so it fails when that defence is removed.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import net from 'node:net';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { createWSServer } from '../core/nostr-server.js';
import { NostrWSServer as FullServer } from '../core/server.js';
import type { NostrWSServerOptions } from '../types/websocket.js';
import { signEvent, randomKey, sleep, waitFor } from './helpers/relay-stub.js';

const cleanups: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()!();
  vi.restoreAllMocks();
});

type ServerKind = 'createServer' | 'NostrWSServer';
const KINDS = ['createServer', 'NostrWSServer'] as const;

async function startServer(kind: ServerKind, opts: Partial<NostrWSServerOptions> = {}) {
  const base = { port: 0, host: '127.0.0.1', ...opts } as NostrWSServerOptions;
  const server = kind === 'createServer' ? createWSServer(base) : new FullServer({ pingInterval: 0, ...base });
  const wss = (server as unknown as Record<string, { address(): AddressInfo; once(e: string, cb: () => void): void }>)[
    kind === 'createServer' ? 'server' : 'wss'
  ];
  await new Promise<void>(r => wss.once('listening', () => r()));
  let stopped = false;
  const stop = () => {
    if (!stopped) server.stop();
    stopped = true;
  };
  cleanups.push(stop);
  return { port: wss.address().port, stop };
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

const timeouts = () => process.getActiveResourcesInfo().filter(r => r === 'Timeout').length;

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

for (const kind of KINDS) {
  describe(`S1 (${kind}): a client that never reads is terminated`, () => {
    it('destroys the socket once unsent data passes maxBufferedBytes', async () => {
      let closedOnServer = false;
      // pending cap raised so only the bufferedAmount guard can close this client
      const { port } = await startServer(kind, {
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
      const { port } = await startServer(kind, {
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
      const { port } = await startServer(kind, { maxVerificationFailures: 5 });
      const flooder = await client(port);
      const code = new Promise<number>(r => flooder.ws.once('close', c => r(c)));
      const bad = JSON.stringify(['EVENT', { ...signEvent(randomKey()), content: 'forged' }]);
      for (let i = 0; i < 50; i++) flooder.ws.send(bad);
      expect(await code).toBe(1008);
    });
  });

  describe(`S4 (${kind}): onConnection is bounded by handlerTimeoutMs`, () => {
    it('a never-settling onConnection is reported and frames are processed anyway', async () => {
      const errors: string[] = [];
      const { port } = await startServer(kind, {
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

  describe(`S2/S5 (${kind}): pending cap and handler timeout`, () => {
    it('closes a client with 1008 when its backlog passes maxPendingPerClient', async () => {
      const { port } = await startServer(kind, {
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
      const { port } = await startServer(kind, {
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
    const { port } = await startServer('createServer', {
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

for (const kind of KINDS) {
  describe(`S4 (${kind}): ready timer`, () => {
    it('is cleared when the connection closes', async () => {
      let connected = 0;
      const { port } = await startServer(kind, {
        handlerTimeoutMs: 60_000,
        onConnection: () => {
          connected++;
          return new Promise<void>(() => {});
        },
      });
      const before = timeouts();
      const sockets = (await Promise.all(Array.from({ length: 20 }, () => client(port)))).map(c => c.ws);
      await waitFor(() => connected === 20, 2000);
      expect(timeouts()).toBeGreaterThanOrEqual(before + 18);
      for (const ws of sockets) ws.terminate();
      await waitFor(() => timeouts() <= before + 2, 2000);
    });

    it('is cleared by stop() so no timer outlives the server', async () => {
      let connected = 0;
      const { port, stop } = await startServer(kind, {
        handlerTimeoutMs: 60_000,
        onConnection: () => {
          connected++;
          return new Promise<void>(() => {});
        },
      });
      const before = timeouts();
      await Promise.all(Array.from({ length: 200 }, () => client(port)));
      await waitFor(() => connected === 200, 5000);
      expect(timeouts()).toBeGreaterThanOrEqual(before + 195);
      stop();
      // Checked synchronously: stop() itself releases the ready timers. The
      // full server also closes each socket, and ws arms one close timer each.
      const wsCloseTimers = kind === 'NostrWSServer' ? 200 : 0;
      expect(timeouts()).toBeLessThanOrEqual(before + wsCloseTimers + 5);
    });
  });

  describe(`S3/S4 (${kind}): onConnection failure is reported once`, () => {
    it('a rejection after the timeout does not reach onError a second time', async () => {
      const errors: string[] = [];
      const { port } = await startServer(kind, {
        handlerTimeoutMs: 50,
        onConnection: () => sleep(150).then(() => Promise.reject(new Error('late failure'))),
        onError: e => void errors.push(e.message),
      });
      await client(port);
      await sleep(350);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toMatch(/onConnection timed out/);
    });

    it('a rejection before the timeout is reported once', async () => {
      const errors: string[] = [];
      const { port } = await startServer(kind, {
        handlerTimeoutMs: 100,
        onConnection: () => Promise.reject(new Error('early failure')),
        onError: e => void errors.push(e.message),
      });
      await client(port);
      await sleep(250);
      expect(errors).toEqual(['early failure']);
    });

    it('a synchronous throw is reported once', async () => {
      const errors: string[] = [];
      const { port } = await startServer(kind, {
        handlerTimeoutMs: 100,
        onConnection: () => {
          throw new Error('sync failure');
        },
        onError: e => void errors.push(e.message),
      });
      await client(port);
      await sleep(250);
      expect(errors).toEqual(['sync failure']);
    });
  });
}


for (const kind of KINDS) {
  describe(`S6 (${kind}): inbound frames are screened`, () => {
    async function setup(opts: Partial<NostrWSServerOptions> = {}) {
      const received: unknown[] = [];
      const { port } = await startServer(kind, { onMessage: m => void received.push(m), ...opts });
      const c = await client(port);
      return { ...c, received };
    }

    it('drops malformed and forged frames before onMessage and caps subscriptions', async () => {
      const { ws, received, replies } = await setup({ maxSubscriptionsPerClient: 2 });
      const sk = randomKey();
      const good = signEvent(sk);
      const forged = { ...signEvent(sk), content: 'forged' };
      ws.send('{"not":"array"}');
      ws.send('["toString"]');
      ws.send('not json');
      ws.send(JSON.stringify(['EVENT', forged]));
      ws.send(JSON.stringify(['EVENT', good]));
      ws.send(JSON.stringify(['REQ', 'a', {}]));
      ws.send(JSON.stringify(['REQ', 'b', {}]));
      ws.send(JSON.stringify(['REQ', 'c', {}]));
      ws.send(JSON.stringify(['CLOSE', 'a']));
      ws.send(JSON.stringify(['REQ', 'c', {}]));
      await waitFor(() => received.length === 5 && replies.length === 5);
      expect((received as unknown[][]).map(m => m[0])).toEqual(['EVENT', 'REQ', 'REQ', 'CLOSE', 'REQ']);
      expect(replies.map(r => JSON.stringify(r)).sort()).toEqual(
        [
          ['NOTICE', 'invalid: malformed message'],
          ['NOTICE', 'invalid: malformed message'],
          ['NOTICE', 'invalid: message is not JSON'],
          ['OK', forged.id, false, 'invalid: bad event id or signature'],
          ['CLOSED', 'c', 'error: too many subscriptions (max 2)'],
        ]
          .map(r => JSON.stringify(r))
          .sort()
      );
    });

    it('verifyEvents: false passes a forged event through', async () => {
      const { ws, received } = await setup({ verifyEvents: false });
      ws.send(JSON.stringify(['EVENT', { ...signEvent(randomKey()), content: 'forged' }]));
      await waitFor(() => received.length === 1);
    });

    it('S7: a throwing onError is contained and a throwing onClose reaches onError', async () => {
      const errors: string[] = [];
      const { port } = await startServer(kind, {
        onMessage: () => {
          throw new Error('handler failure');
        },
        onError: e => {
          errors.push(e.message);
          throw new Error('onError failure');
        },
        onClose: () => {
          throw new Error('onClose failure');
        },
      });
      const c = await client(port);
      c.ws.send(JSON.stringify(['REQ', 's', {}]));
      await waitFor(() => errors.includes('handler failure'));
      c.ws.close();
      await waitFor(() => errors.includes('onClose failure'));
    });

    it('S9: does not write per-message log output', async () => {
      const spies = (['log', 'info', 'debug'] as const).map(k => vi.spyOn(console, k).mockImplementation(() => {}));
      const { ws, received } = await setup();
      ws.send(JSON.stringify(['EVENT', signEvent(randomKey(), { content: 'secret ciphertext' })]));
      await waitFor(() => received.length === 1);
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    });
  });
}

describe('S8: NostrWSServer port', () => {
  it('port: 0 binds an ephemeral port instead of 8080', async () => {
    const { port } = await startServer('NostrWSServer', { port: 0 });
    expect(port).toBeGreaterThan(0);
    expect(port).not.toBe(8080);
  });
});
