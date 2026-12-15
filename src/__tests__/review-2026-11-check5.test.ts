/**
 * Regression tests for the round-5 check (section C): the onConnection ready
 * timer is released on close and on stop(), and an onConnection failure is
 * reported to onError exactly once.
 */
import { describe, it, expect, afterEach } from 'vitest';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { createWSServer } from '../core/nostr-server.js';
import { NostrWSServer as FullServer } from '../core/server.js';
import type { NostrWSServerOptions } from '../types/websocket.js';
import { sleep, waitFor } from './helpers/relay-stub.js';

const cleanups: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()!();
});

type ServerKind = 'createServer' | 'NostrWSServer';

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
  ws.on('error', () => {});
  await new Promise(r => ws.once('open', r));
  cleanups.push(() => ws.terminate());
  return ws;
}

const timeouts = () => process.getActiveResourcesInfo().filter(r => r === 'Timeout').length;

for (const kind of ['createServer', 'NostrWSServer'] as const) {
  describe(`ready timer (${kind})`, () => {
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
      const sockets = await Promise.all(Array.from({ length: 20 }, () => client(port)));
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

  describe(`onConnection failure is reported once (${kind})`, () => {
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
