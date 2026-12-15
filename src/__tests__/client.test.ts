import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NostrWSClient } from '../core/client';
import { ConnectionState } from '../types/messages';
import type { NostrWSMessage } from '../types/messages';
import { fakeFactory, EVENT } from './helpers/fake-socket';

describe('NostrWSClient (compat wrapper)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  async function connected(opts: ConstructorParameters<typeof NostrWSClient>[1] = {}) {
    const f = fakeFactory();
    const states: ConnectionState[] = [];
    const client = new NostrWSClient(['wss://a.test', 'wss://b.test'], {
      socketFactory: f.factory,
      onStateChange: (s) => states.push(s),
      ...opts
    });
    const p = client.connect();
    f.last().serverOpen();
    await p;
    return { client, f, states };
  }

  it('passes raw frames to onMessage', async () => {
    const onMessage = vi.fn();
    const { client, f } = await connected({ onMessage });
    f.last().serverSend(['NOTICE', 'hi']);
    expect(onMessage).toHaveBeenCalledWith('["NOTICE","hi"]');
    await client.disconnect();
  });

  it('reconnects by default, fails over, and replays REQ subscriptions', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { client, f, states } = await connected();
    await client.sendMessage(['REQ', 's1', { kinds: [1] }] as NostrWSMessage);
    await client.sendMessage(['REQ', 's2', { kinds: [2] }] as NostrWSMessage);
    await client.sendMessage(['CLOSE', 's2'] as NostrWSMessage);

    f.last().serverClose();
    expect(client.getConnectionState()).toBe(ConnectionState.RECONNECTING);
    await client.sendMessage(['EVENT', EVENT] as NostrWSMessage);
    await vi.advanceTimersByTimeAsync(1);
    expect(f.last().url).toBe('wss://b.test');
    f.last().serverOpen();
    await vi.advanceTimersByTimeAsync(0);

    expect(client.getConnectionState()).toBe(ConnectionState.CONNECTED);
    expect(f.last().frames()).toEqual([
      ['REQ', 's1', { kinds: [1] }],
      ['EVENT', EVENT]
    ]);
    expect(states).toEqual([
      ConnectionState.CONNECTING,
      ConnectionState.CONNECTED,
      ConnectionState.RECONNECTING,
      ConnectionState.CONNECTED
    ]);
    await client.disconnect();
  });

  it('rejects sendMessage when disconnected', async () => {
    const client = new NostrWSClient(['wss://a.test']);
    await expect(client.sendMessage(['CLOSE', 'x'] as NostrWSMessage)).rejects.toThrow('Not connected');
  });

  it('accepts a single relay URL string and rejects an empty list', async () => {
    const f = fakeFactory();
    const client = new NostrWSClient('wss://solo.test', { socketFactory: f.factory });
    const p = client.connect();
    f.last().serverOpen();
    await p;
    expect(f.last().url).toBe('wss://solo.test');
    await client.disconnect();
    expect(() => new NostrWSClient([])).toThrow('at least one relay URL');
  });

  it('connect(); disconnect(); connect() ends connected, and disconnect stays down', async () => {
    const f = fakeFactory();
    const client = new NostrWSClient('wss://a.test', { socketFactory: f.factory });
    const first = client.connect().catch(() => {});
    await client.disconnect();
    const second = client.connect();
    f.last().serverOpen();
    await second;
    await first;
    expect(client.getConnectionState()).toBe(ConnectionState.CONNECTED);
    await client.disconnect();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(client.getConnectionState()).toBe(ConnectionState.DISCONNECTED);
    expect(f.sockets.every((s) => s.closed || s.readyState === 3)).toBe(true);
  });

  it('an accept-then-drop relay still reaches FAILED after retryAttempts', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const f = fakeFactory();
    const client = new NostrWSClient('wss://a.test', { socketFactory: f.factory, retryAttempts: 3 });
    const p = client.connect();
    f.last().serverOpen();
    await p;
    for (let i = 0; i < 10 && client.getConnectionState() !== ConnectionState.FAILED; i++) {
      f.last().serverSend(['NOTICE', 'bye']);
      f.last().serverClose();
      await vi.advanceTimersByTimeAsync(1);
      if (f.last().readyState === 0) f.last().serverOpen();
      await vi.advanceTimersByTimeAsync(0);
    }
    expect(client.getConnectionState()).toBe(ConnectionState.FAILED);
    expect(f.sockets).toHaveLength(4);
  });

  it('uses retryDelay as the first backoff ceiling', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const f = fakeFactory();
    const client = new NostrWSClient('wss://a.test', { socketFactory: f.factory, retryDelay: 1000 });
    const p = client.connect();
    f.last().serverOpen();
    await p;
    f.last().serverClose();
    await vi.advanceTimersByTimeAsync(999);
    expect(f.sockets).toHaveLength(2);
    await client.disconnect();
  });

  it('restores the reconnect budget after stableConnectionMs of uptime', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const f = fakeFactory();
    const client = new NostrWSClient('wss://a.test', {
      socketFactory: f.factory,
      retryAttempts: 1,
      stableConnectionMs: 1000
    });
    const p = client.connect();
    f.last().serverOpen();
    await p;
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(1000);
      f.last().serverClose();
      await vi.advanceTimersByTimeAsync(1);
      f.last().serverOpen();
      await vi.advanceTimersByTimeAsync(0);
      expect(client.getConnectionState()).toBe(ConnectionState.CONNECTED);
    }
    await client.disconnect();
  });
});
