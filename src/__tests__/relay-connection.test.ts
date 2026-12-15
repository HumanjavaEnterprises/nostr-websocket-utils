import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { RelayConnection } from '../relay/connection';
import { QueueOverflowError, PublishTimeoutError, ConnectionClosedError } from '../relay/types';
import type { RelayState } from '../relay/types';
import { fakeFactory, EVENT, eventWithId } from './helpers/fake-socket';

const URL = 'wss://relay.test';

describe('RelayConnection', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup(opts: ConstructorParameters<typeof RelayConnection>[1] = {}) {
    const f = fakeFactory();
    const conn = new RelayConnection(URL, { socketFactory: f.factory, ...opts });
    const states: RelayState[] = [];
    conn.on('state', (s) => states.push(s));
    return { conn, f, states };
  }

  it('connect() resolves on open and emits the state sequence', async () => {
    const { conn, f, states } = setup();
    const p = conn.connect();
    f.last().serverOpen();
    await p;
    expect(conn.state).toBe('open');
    f.last().serverClose();
    expect(states).toEqual(['connecting', 'open', 'reconnecting']);
    conn.close();
    expect(conn.state).toBe('closed');
  });

  it('replays REQ with the same id and filters after reconnect', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { conn, f } = setup();
    const sub = conn.subscribe([{ kinds: [24133], '#p': ['x'] }], { onEvent: () => {} });
    f.last().serverOpen();
    expect(f.last().frames()).toEqual([['REQ', sub.id, { kinds: [24133], '#p': ['x'] }]]);

    f.last().serverClose();
    vi.advanceTimersByTime(1);
    expect(f.sockets).toHaveLength(2);
    f.last().serverOpen();
    expect(f.last().frames()).toEqual([['REQ', sub.id, { kinds: [24133], '#p': ['x'] }]]);
    conn.close();
  });

  it('backoff delays stay within full-jitter bounds and are capped', () => {
    const delays: number[] = [];
    const spy = vi.spyOn(globalThis, 'setTimeout');
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const { conn, f } = setup({ reconnect: { initialMs: 100, maxMs: 1000 }, connectTimeoutMs: 1e9 });
    conn.connect().catch(() => {});
    for (let i = 0; i < 6; i++) {
      spy.mockClear();
      f.last().serverClose();
      const call = spy.mock.calls.find(([, ms]) => typeof ms === 'number' && ms < 1e9);
      delays.push(call?.[1] as number);
      vi.advanceTimersByTime(2000);
    }
    expect(delays).toEqual([99, 199, 399, 799, 999, 999]);
    conn.close();
  });

  it('gives up after maxAttempts and rejects pending publishes', async () => {
    const { conn, f } = setup({ reconnect: { maxAttempts: 1, initialMs: 10 } });
    const pub = conn.publish(EVENT);
    f.last().serverClose();
    vi.advanceTimersByTime(20);
    f.last().serverClose();
    expect(conn.state).toBe('failed');
    await expect(pub).rejects.toBeInstanceOf(ConnectionClosedError);
  });

  it('stall watchdog reconnects after stallTimeoutMs of silence; inbound frames reset it', () => {
    const { conn, f } = setup({ stallTimeoutMs: 1000 });
    const stall = vi.fn();
    conn.on('stall', stall);
    conn.subscribe([{ kinds: [1] }], { onEvent: () => {} });
    f.last().serverOpen();
    vi.advanceTimersByTime(900);
    f.last().serverSend(['NOTICE', 'still here']);
    vi.advanceTimersByTime(900);
    expect(stall).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(stall).toHaveBeenCalledTimes(1);
    expect(conn.state).toBe('reconnecting');
    expect(f.sockets[0].closed).toBe(true);
    conn.close();
  });

  it('watchdog stays idle with no subscriptions', () => {
    const { conn, f } = setup({ stallTimeoutMs: 1000 });
    const stall = vi.fn();
    conn.on('stall', stall);
    conn.connect();
    f.last().serverOpen();
    vi.advanceTimersByTime(10_000);
    expect(stall).not.toHaveBeenCalled();
    expect(conn.state).toBe('open');
    conn.close();
  });

  it('pause() closes and stays quiet; resume() reconnects, resubscribes and flushes', () => {
    const { conn, f } = setup();
    const sub = conn.subscribe([{ kinds: [1] }], { onEvent: () => {} });
    f.last().serverOpen();
    conn.pause();
    expect(conn.state).toBe('paused');
    expect(f.last().closed).toBe(true);
    conn.sendRaw(['AUTH', EVENT]);
    vi.advanceTimersByTime(120_000);
    expect(f.sockets).toHaveLength(1);

    conn.resume();
    expect(f.sockets).toHaveLength(2);
    f.last().serverOpen();
    expect(f.last().frames()).toEqual([
      ['REQ', sub.id, { kinds: [1] }],
      ['AUTH', EVENT]
    ]);
    conn.close();
  });

  it('bounded queue: the overflow evicts the oldest and rejects its publish', async () => {
    const { conn } = setup({ maxQueue: 100, publishTimeoutMs: 1e9 });
    const first = conn.publish(eventWithId('0'));
    for (let i = 1; i <= 100; i++) {
      conn.publish({ ...EVENT, id: ('f' + i.toString(16)).padStart(64, '0') }).catch(() => {});
    }
    await expect(first).rejects.toBeInstanceOf(QueueOverflowError);
    expect(conn.queueSize).toBe(100);
    conn.close();
  });

  it('maps OK true/false to { accepted, message }', async () => {
    const { conn, f } = setup();
    conn.connect();
    f.last().serverOpen();
    const a = conn.publish(eventWithId('1'));
    const b = conn.publish(eventWithId('2'));
    expect(f.last().frames()[0]).toEqual(['EVENT', eventWithId('1')]);
    f.last().serverSend(['OK', '1'.repeat(64), true, '']);
    f.last().serverSend(['OK', '2'.repeat(64), false, 'blocked: nope']);
    await expect(a).resolves.toEqual({ accepted: true, message: '', relay: URL });
    await expect(b).resolves.toEqual({ accepted: false, message: 'blocked: nope', relay: URL });
    conn.close();
  });

  it('re-sends an unacknowledged publish after reconnect, once', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { conn, f } = setup({ publishTimeoutMs: 1e9 });
    conn.connect();
    f.last().serverOpen();
    const p = conn.publish(EVENT);
    f.last().serverClose();
    vi.advanceTimersByTime(1);
    f.last().serverOpen();
    expect(f.last().frames()).toEqual([['EVENT', EVENT]]);
    f.last().serverSend(['OK', EVENT.id, true, '']);
    await expect(p).resolves.toMatchObject({ accepted: true });
    conn.close();
  });

  it('backoff keeps growing when a relay opens then drops without sending anything', () => {
    const delays: number[] = [];
    const spy = vi.spyOn(globalThis, 'setTimeout');
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const { conn, f } = setup({ reconnect: { initialMs: 100, maxMs: 1000 }, connectTimeoutMs: 1e9 });
    conn.connect().catch(() => {});
    for (let i = 0; i < 4; i++) {
      f.last().serverOpen();
      spy.mockClear();
      f.last().serverClose();
      const call = spy.mock.calls.find(([, ms]) => typeof ms === 'number' && ms < 1e9);
      delays.push(call?.[1] as number);
      vi.advanceTimersByTime(2000);
    }
    expect(delays).toEqual([99, 199, 399, 799]);
    conn.close();
  });

  it('publish rejects on timeout', async () => {
    const { conn, f } = setup({ publishTimeoutMs: 500 });
    conn.connect();
    f.last().serverOpen();
    const p = conn.publish(EVENT);
    vi.advanceTimersByTime(501);
    await expect(p).rejects.toBeInstanceOf(PublishTimeoutError);
    conn.close();
  });

  it('CLOSED removes the subscription, calls onClosed, and is not replayed', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { conn, f } = setup();
    const onClosed = vi.fn();
    const sub = conn.subscribe([{ kinds: [1] }], { onEvent: () => {}, onClosed });
    f.last().serverOpen();
    f.last().serverSend(['CLOSED', sub.id, 'auth-required: sign in']);
    expect(onClosed).toHaveBeenCalledWith('auth-required: sign in', URL);
    expect(conn.subscriptionCount).toBe(0);
    f.last().serverClose();
    vi.advanceTimersByTime(1);
    f.last().serverOpen();
    expect(f.last().frames()).toEqual([]);
    conn.close();
  });

  it('emits NOTICE and AUTH', () => {
    const { conn, f } = setup();
    const notice = vi.fn();
    const auth = vi.fn();
    conn.on('notice', notice);
    conn.on('auth', auth);
    conn.connect();
    f.last().serverOpen();
    f.last().serverSend(['NOTICE', 'hello']);
    f.last().serverSend(['AUTH', 'challenge-1']);
    expect(notice).toHaveBeenCalledWith('hello');
    expect(auth).toHaveBeenCalledWith('challenge-1');
    conn.close();
  });

  it('delivers events and calls onEose once', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { conn, f } = setup();
    const onEvent = vi.fn();
    const onEose = vi.fn();
    const sub = conn.subscribe([{ kinds: [1] }], { onEvent, onEose });
    f.last().serverOpen();
    f.last().serverSend(['EVENT', sub.id, EVENT]);
    f.last().serverSend(['EVENT', 'other-sub', EVENT]);
    f.last().serverSend(['EOSE', sub.id]);
    f.last().serverClose();
    vi.advanceTimersByTime(1);
    f.last().serverOpen();
    f.last().serverSend(['EOSE', sub.id]);
    expect(onEvent).toHaveBeenCalledTimes(1);
    expect(onEvent).toHaveBeenCalledWith(EVENT, URL);
    expect(onEose).toHaveBeenCalledTimes(1);
    conn.close();
  });

  it('handle.close() sends CLOSE and stops delivery', () => {
    const { conn, f } = setup();
    const onEvent = vi.fn();
    const sub = conn.subscribe([{ kinds: [1] }], { onEvent });
    f.last().serverOpen();
    sub.close();
    expect(f.last().frames()[1]).toEqual(['CLOSE', sub.id]);
    f.last().serverSend(['EVENT', sub.id, EVENT]);
    expect(onEvent).not.toHaveBeenCalled();
    conn.close();
  });

  it('ignores malformed frames', () => {
    const { conn, f } = setup();
    const onEvent = vi.fn();
    const sub = conn.subscribe([{ kinds: [1] }], { onEvent });
    f.last().serverOpen();
    f.last().serverSend('not json');
    f.last().serverSend(['EVENT', sub.id, { id: 'short' }]);
    f.last().serverSend({ not: 'an array' });
    expect(onEvent).not.toHaveBeenCalled();
    expect(conn.state).toBe('open');
    conn.close();
  });

  it('connect timeout drops a socket that never opens', () => {
    const { conn, f } = setup({ connectTimeoutMs: 1000, reconnect: false });
    conn.connect().catch(() => {});
    vi.advanceTimersByTime(1001);
    expect(f.sockets[0].closed).toBe(true);
    expect(conn.state).toBe('failed');
  });

  it('close() rejects pending publishes and is terminal', async () => {
    const { conn } = setup();
    const p = conn.publish(EVENT);
    conn.close();
    await expect(p).rejects.toBeInstanceOf(ConnectionClosedError);
    await expect(conn.publish(EVENT)).rejects.toBeInstanceOf(ConnectionClosedError);
  });

  it('drops inbound frames over maxMessageBytes (UTF-8 bytes)', () => {
    const { conn, f } = setup({ maxMessageBytes: 200 });
    const notices: string[] = [];
    conn.on('notice', (n) => notices.push(n));
    conn.connect();
    f.last().serverOpen();
    f.last().serverSend(['NOTICE', 'x'.repeat(300)]);
    f.last().serverSend(['NOTICE', '\u00e9'.repeat(100)]); // 100 chars, 200 bytes + framing
    f.last().serverSend(['NOTICE', 'ok']);
    expect(notices).toEqual(['ok']);
    conn.close();
  });

  it('accepts OK without a message and CLOSED without a reason', () => {
    const { conn, f } = setup();
    const onClosed = vi.fn();
    const sub = conn.subscribe([{ kinds: [1] }], { onClosed });
    f.last().serverOpen();
    const p = conn.publish(EVENT);
    f.last().serverSend(['OK', EVENT.id, true]);
    f.last().serverSend(['CLOSED', sub.id]);
    expect(onClosed).toHaveBeenCalledTimes(1);
    conn.close();
    return expect(p).resolves.toMatchObject({ accepted: true });
  });

  it('NOTICE-then-drop still reaches failed after maxAttempts', () => {
    const { conn, f } = setup({ reconnect: { maxAttempts: 3, initialMs: 10, maxMs: 10 } });
    conn.connect().catch(() => {});
    for (let i = 0; i < 10 && conn.state !== 'failed'; i++) {
      f.last().serverOpen();
      f.last().serverSend(['NOTICE', 'hello']);
      f.last().serverClose();
      vi.advanceTimersByTime(20);
    }
    expect(conn.state).toBe('failed');
    expect(f.sockets).toHaveLength(4);
  });

  it('restores the reconnect budget after reconnect.stableMs of uptime', () => {
    const { conn, f } = setup({ reconnect: { maxAttempts: 1, initialMs: 10, maxMs: 10, stableMs: 1000 } });
    conn.connect().catch(() => {});
    for (let i = 0; i < 5; i++) {
      f.last().serverOpen();
      vi.advanceTimersByTime(1000);
      f.last().serverClose();
      vi.advanceTimersByTime(20);
      expect(conn.state).not.toBe('failed');
    }
    expect(f.sockets).toHaveLength(6);
    conn.close();
  });

  it('a socket that opens after the connect timeout never becomes live', () => {
    const { conn, f } = setup({ connectTimeoutMs: 100, reconnect: false });
    conn.connect().catch(() => {});
    const late = f.last();
    vi.advanceTimersByTime(101);
    expect(conn.state).toBe('failed');
    late.serverOpen();
    late.serverSend(['NOTICE', 'late']);
    expect(conn.state).toBe('failed');
  });

  it('a throwing or rejecting listener does not break the connection', async () => {
    const { conn, f } = setup();
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      conn.on('notice', () => {
        throw new Error('sync');
      });
      conn.on('notice', (async () => {
        throw new Error('async');
      }) as unknown as (m: string) => void);
      const seen = vi.fn();
      conn.on('notice', seen);
      conn.connect();
      f.last().serverOpen();
      f.last().serverSend(['NOTICE', 'n']);
      expect(seen).toHaveBeenCalledWith('n');
      expect(conn.state).toBe('open');
      vi.useRealTimers();
      await new Promise((r) => setTimeout(r, 10));
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
      conn.close();
    }
  });
});
