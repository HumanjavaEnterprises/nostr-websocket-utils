import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { RelayPool } from '../relay/pool';
import { fakeFactory, EVENT } from './helpers/fake-socket';

const A = 'wss://a.test';
const B = 'wss://b.test';

describe('RelayPool', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup() {
    const f = fakeFactory();
    const pool = new RelayPool([A, B], { socketFactory: f.factory });
    const sock = (url: string) => f.sockets.filter((s) => s.url === url).at(-1)!;
    return { pool, f, sock };
  }

  it('dedupes events across relays and fires onEose once both relays are done', () => {
    const { pool, sock } = setup();
    const onEvent = vi.fn();
    const onEose = vi.fn();
    const sub = pool.subscribe([{ kinds: [1] }], { onEvent, onEose });
    sock(A).serverOpen();
    sock(B).serverOpen();
    sock(A).serverSend(['EVENT', sub.id, EVENT]);
    sock(B).serverSend(['EVENT', sub.id, EVENT]);
    sock(A).serverSend(['EOSE', sub.id]);
    expect(onEose).not.toHaveBeenCalled();
    sock(B).serverSend(['EOSE', sub.id]);
    expect(onEvent).toHaveBeenCalledTimes(1);
    expect(onEose).toHaveBeenCalledTimes(1);
    pool.close();
  });

  it('fires onEose after the timeout when a relay stays silent', () => {
    const { pool, sock } = setup();
    const onEose = vi.fn();
    const sub = pool.subscribe([{ kinds: [1] }], { onEvent: () => {}, onEose });
    sock(A).serverOpen();
    sock(A).serverSend(['EOSE', sub.id]);
    vi.advanceTimersByTime(5000);
    expect(onEose).toHaveBeenCalledTimes(1);
    pool.close();
  });

  it('publish returns one result per relay', async () => {
    const { pool, sock } = setup();
    const p = pool.publish(EVENT);
    sock(A).serverOpen();
    sock(B).serverOpen();
    sock(A).serverSend(['OK', EVENT.id, true, '']);
    sock(B).serverSend(['OK', EVENT.id, false, 'rate-limited: slow down']);
    await expect(p).resolves.toEqual([
      { accepted: true, message: '', relay: A },
      { accepted: false, message: 'rate-limited: slow down', relay: B }
    ]);
    pool.close();
  });

  it('state events carry the relay url', () => {
    const { pool, sock } = setup();
    const seen: string[] = [];
    pool.on('state', (url, state) => seen.push(`${url} ${state}`));
    pool.connect().catch(() => {});
    sock(A).serverOpen();
    pool.pause();
    expect(seen).toEqual([
      `${A} connecting`,
      `${B} connecting`,
      `${A} open`,
      `${A} paused`,
      `${B} paused`
    ]);
    expect(pool.states()).toEqual({ [A]: 'paused', [B]: 'paused' });
    pool.close();
  });
});
