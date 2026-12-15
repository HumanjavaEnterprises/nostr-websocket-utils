/**
 * NIP-11, NIP-05, NIP-26 and fetchJson hardening (review 2026-11).
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { schnorr } from '@noble/curves/secp256k1.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { getRelayInformation } from '../nips/nip-11.js';
import { verifyNIP05Identifier } from '../nips/nip-05.js';
import { validateDelegatedEvent } from '../nips/nip-26.js';
import { fetchJson } from '../utils/http.js';
import type { NostrEvent } from '../types/events.js';
import { signEvent, randomKey } from './helpers/relay-stub.js';

const quiet = { debug() {}, info() {}, warn() {}, error() {} };
const cleanups: Array<() => Promise<void> | void> = [];

afterEach(async () => {
  while (cleanups.length) await cleanups.pop()!();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('NIP-11 fetch', () => {
  it('GETs the relay URL itself with Accept: application/nostr+json', async () => {
    const seen: Array<{ method?: string; url?: string; accept?: string }> = [];
    const server = http.createServer((req, res) => {
      seen.push({ method: req.method, url: req.url, accept: req.headers.accept });
      res.setHeader('content-type', 'application/nostr+json');
      res.end(JSON.stringify({ name: 'stub', supported_nips: [1, 11] }));
    });
    await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
    try {
      const port = (server.address() as AddressInfo).port;
      const info = await getRelayInformation(`ws://127.0.0.1:${port}`);
      expect(info.name).toBe('stub');
      expect(seen).toEqual([{ method: 'GET', url: '/', accept: 'application/nostr+json' }]);
    } finally {
      await new Promise<void>(r => server.close(() => r()));
    }
  });

  it('times out instead of hanging', async () => {
    const server = http.createServer(() => {
      /* never respond */
    });
    await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
    try {
      const port = (server.address() as AddressInfo).port;
      await expect(getRelayInformation(`ws://127.0.0.1:${port}`, { timeoutMs: 100 })).rejects.toThrow(
        'Failed to fetch relay information'
      );
    } finally {
      server.closeAllConnections();
      await new Promise<void>(r => server.close(() => r()));
    }
  });
});

describe('NIP-26 delegation verified against the original conditions string', () => {
  it('accepts a validly signed token whose conditions are in a different order', async () => {
    const delegatorSk = randomKey();
    const delegator = bytesToHex(schnorr.getPublicKey(delegatorSk));
    const delegateeSk = randomKey();
    const delegatee = bytesToHex(schnorr.getPublicKey(delegateeSk));
    const now = Math.floor(Date.now() / 1000);
    const conditions = `created_at<${now + 3600}&kind=1&created_at>${now - 3600}`;
    const token = bytesToHex(
      schnorr.sign(sha256(utf8ToBytes(`nostr:delegation:${delegatee}:${conditions}`)), delegatorSk)
    );
    const event = signEvent(delegateeSk, { kind: 1, tags: [['delegation', delegator, conditions, token]] });
    expect(await validateDelegatedEvent(event as NostrEvent)).toBe(true);

    // tampering with the conditions still fails
    const tampered = { ...event, tags: [['delegation', delegator, conditions.replace('kind=1', 'kind=1 '), token]] };
    expect(await validateDelegatedEvent(tampered as NostrEvent)).toBe(false);
  });
});

describe('NIP-05 fetch hardening', () => {
  it('rejects identifiers whose domain is not a plain hostname, without fetching', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    for (const id of [
      'bob@victim.example/uploads/evil.json?',
      'bob@victim.example:8443',
      'bob@user:pw@victim.example',
      'bob@127.0.0.1',
      'bob@localhost',
      'bob@victim.example#x',
    ]) {
      const r = await verifyNIP05Identifier(id, 'a'.repeat(64), quiet);
      expect(r.valid, id).toBe(false);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('refuses redirects, uses a timeout, and lowercases the name', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(null, { status: 302, headers: { location: 'https://evil.example/' } });
    });
    const r = await verifyNIP05Identifier('BOB@example.com', 'a'.repeat(64), quiet);
    expect(r.valid).toBe(false);
    expect(calls[0].url).toBe('https://example.com/.well-known/nostr.json?name=bob');
    expect(calls[0].init.redirect).toBe('manual');
    expect(calls[0].init.signal).toBeInstanceOf(AbortSignal);
  });
});

describe('fetchJson: HTTP body cap is enforced while streaming', () => {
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

describe('NIP-05 numeric and non-ASCII hosts', () => {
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
