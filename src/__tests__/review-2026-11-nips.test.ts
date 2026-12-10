/**
 * Regression tests for the 2026-11-10 review (transport.md W4-server, W5, W6, W11).
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { schnorr } from '@noble/curves/secp256k1.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { validateMessage, validateEventShape } from '../nips/nip-01.js';
import { getRelayInformation } from '../nips/nip-11.js';
import { verifyNIP05Identifier } from '../nips/nip-05.js';
import { validateDelegatedEvent } from '../nips/nip-26.js';
import { verifyEvent } from '../core/verify.js';
import { parseRelayMessage } from '../core/relay-message.js';
import type { NostrWSMessage } from '../types/messages.js';
import type { NostrEvent } from '../types/events.js';
import { signEvent, randomKey } from './helpers/relay-stub.js';

const quiet = { debug() {}, info() {}, warn() {}, error() {} };
const m = (x: unknown) => x as NostrWSMessage;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('W5: validateMessage rejects junk', () => {
  it('rejects inherited property names as message types', () => {
    expect(validateMessage(m(['toString']))).toBe(false);
    expect(validateMessage(m(['__proto__']))).toBe(false);
    expect(validateMessage(m(['constructor', 1]))).toBe(false);
    expect(validateMessage(m(['hasOwnProperty', 'x']))).toBe(false);
  });

  it('checks AUTH shape (NIP-42)', () => {
    expect(validateMessage(m(['AUTH', { x: 1 }]))).toBe(false);
    expect(validateMessage(m(['AUTH', 'challenge']))).toBe(true);
    const authEvent = signEvent(randomKey(), { kind: 22242, tags: [['challenge', 'c']] });
    expect(validateMessage(m(['AUTH', authEvent]))).toBe(true);
    expect(validateMessage(m(['AUTH', { ...authEvent, kind: 1 }]))).toBe(false);
  });

  it('checks COUNT shape (NIP-45)', () => {
    expect(validateMessage(m(['COUNT', 's', { kinds: [1] }]))).toBe(true);
    expect(validateMessage(m(['COUNT', 's']))).toBe(false);
    expect(validateMessage(m(['COUNT', 1, {}]))).toBe(false);
  });

  it('rejects a relay EVENT frame with a non-string subscription id', () => {
    const e = signEvent(randomKey());
    expect(validateMessage(m(['EVENT', 's', e]))).toBe(true);
    expect(validateMessage(m(['EVENT', 7, e]))).toBe(false);
  });

  it('requires every tag element to be a string', () => {
    const e = signEvent(randomKey(), { tags: [['p', 'ab']] });
    expect(validateEventShape(e).valid).toBe(true);
    expect(validateEventShape({ ...e, tags: [['p', 5]] }).valid).toBe(false);
    expect(validateEventShape({ ...e, tags: [['p', null]] }).valid).toBe(false);
  });

  it('uses own-property checks for event fields', () => {
    const e = signEvent(randomKey());
    const inherited = Object.create(e);
    expect(validateEventShape(inherited).valid).toBe(false);
  });

  it('validateEventShape is shape-only; verifyEvent checks id + sig', async () => {
    const e = signEvent(randomKey());
    const forged = { ...e, content: 'tampered' };
    expect(validateEventShape(forged).valid).toBe(true);
    expect(await verifyEvent(e)).toBe(true);
    expect(await verifyEvent(forged)).toBe(false);
    expect(await verifyEvent({ ...e, sig: e.sig.toUpperCase() })).toBe(false);
  });
});

describe('W4: parseRelayMessage strict shapes', () => {
  it('rejects client->relay types and extra elements', () => {
    expect(parseRelayMessage('["REQ","s",{}]').ok).toBe(false);
    expect(parseRelayMessage('["EOSE","s","extra"]').ok).toBe(false);
    expect(parseRelayMessage('["NOTICE"]').ok).toBe(false);
    expect(parseRelayMessage('["COUNT","s",{"count":-1}]').ok).toBe(false);
    expect(parseRelayMessage(`["EOSE","${'x'.repeat(65)}"]`).ok).toBe(false);
  });
});

describe('W4: servers do not log every inbound message', () => {
  it('nostr-server does not write per-message output', async () => {
    const { createServer } = await import('../index.js');
    const { WebSocket } = await import('ws');
    const spies = (['log', 'info', 'debug'] as const).map(k => vi.spyOn(console, k).mockImplementation(() => {}));
    const received: unknown[] = [];
    const server = createServer({ port: 0, host: '127.0.0.1', onMessage: msg => void received.push(msg) });
    const wss = (server as unknown as { server: { address(): AddressInfo; once(e: string, cb: () => void): void } }).server;
    await new Promise<void>(r => wss.once('listening', () => r()));
    const port = wss.address().port;
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    await new Promise(r => ws.once('open', r));
    ws.send(JSON.stringify(['EVENT', signEvent(randomKey(), { content: 'secret ciphertext' })]));
    await new Promise(r => setTimeout(r, 100));
    ws.close();
    server.stop();
    expect(received).toHaveLength(1);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});

describe('W6: NIP-11 fetch', () => {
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

describe('W11: NIP-26 delegation verified against the original conditions string', () => {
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

describe('W11: NIP-05 fetch hardening', () => {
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
