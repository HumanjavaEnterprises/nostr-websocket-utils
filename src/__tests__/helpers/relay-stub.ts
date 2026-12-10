/**
 * Local relay stub + event signing helpers for regression tests.
 * Keys are generated at runtime; nothing is written to disk.
 */
import { WebSocketServer, type WebSocket } from 'ws';
import { schnorr } from '@noble/curves/secp256k1.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import type { AddressInfo } from 'node:net';

export interface RelayStub {
  url: string;
  port: number;
  wss: WebSocketServer;
  sockets: WebSocket[];
  received: string[];
  connectionsTotal: () => number;
  broadcast: (frame: string) => void;
  dropAll: () => void;
  close: () => Promise<void>;
}

export async function startRelayStub(
  onConnection?: (ws: WebSocket) => void,
  serverOptions: Record<string, unknown> = {}
): Promise<RelayStub> {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1', ...serverOptions });
  await new Promise<void>(resolve => wss.once('listening', () => resolve()));
  const port = (wss.address() as AddressInfo).port;
  const sockets: WebSocket[] = [];
  const received: string[] = [];
  let total = 0;
  wss.on('connection', ws => {
    total++;
    sockets.push(ws);
    ws.on('message', data => received.push(data.toString()));
    onConnection?.(ws);
  });
  return {
    url: `ws://127.0.0.1:${port}`,
    port,
    wss,
    sockets,
    received,
    connectionsTotal: () => total,
    broadcast: frame => sockets.forEach(s => s.readyState === 1 && s.send(frame)),
    dropAll: () => sockets.forEach(s => s.terminate()),
    close: () =>
      new Promise<void>(resolve => {
        wss.clients.forEach(c => c.terminate());
        wss.close(() => resolve());
      }),
  };
}

export function signEvent(
  sk: Uint8Array,
  partial: { kind?: number; content?: string; tags?: string[][]; created_at?: number } = {}
) {
  const pubkey = bytesToHex(schnorr.getPublicKey(sk));
  const created_at = partial.created_at ?? Math.floor(Date.now() / 1000);
  const kind = partial.kind ?? 1;
  const tags = partial.tags ?? [];
  const content = partial.content ?? 'hello';
  const idBytes = sha256(utf8ToBytes(JSON.stringify([0, pubkey, created_at, kind, tags, content])));
  return {
    id: bytesToHex(idBytes),
    pubkey,
    created_at,
    kind,
    tags,
    content,
    sig: bytesToHex(schnorr.sign(idBytes, sk)),
  };
}

export const randomKey = () => schnorr.utils.randomSecretKey();

export const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export async function waitFor(cond: () => boolean, timeoutMs = 2000, stepMs = 10): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (!cond()) {
    if (Date.now() > end) throw new Error('waitFor: timed out');
    await sleep(stepMs);
  }
}
