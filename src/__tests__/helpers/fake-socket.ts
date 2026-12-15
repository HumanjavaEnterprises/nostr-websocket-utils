/**
 * Controllable stand-in for the platform WebSocket. Tests drive the "server"
 * side explicitly: serverOpen(), serverSend(frame), serverClose(), serverError().
 */
import type { SocketFactory, SocketLike } from '../../relay/types';

export class FakeSocket implements SocketLike {
  readyState = 0;
  sent: string[] = [];
  closed = false;
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: { code?: number; reason?: string }) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;

  constructor(public url: string) {}

  send(data: string): void {
    if (this.readyState !== 1) throw new Error('not open');
    this.sent.push(data);
  }

  close(): void {
    this.closed = true;
    this.readyState = 3;
  }

  /** Parsed frames sent by the client. */
  frames(): unknown[][] {
    return this.sent.map((s) => JSON.parse(s));
  }

  serverOpen(): void {
    this.readyState = 1;
    this.onopen?.({});
  }

  serverSend(frame: unknown): void {
    this.onmessage?.({ data: typeof frame === 'string' ? frame : JSON.stringify(frame) });
  }

  serverClose(code = 1006): void {
    this.readyState = 3;
    this.onclose?.({ code });
  }

  serverError(): void {
    this.onerror?.({ message: 'boom' });
  }
}

export function fakeFactory(): { factory: SocketFactory; sockets: FakeSocket[]; last: () => FakeSocket } {
  const sockets: FakeSocket[] = [];
  return {
    sockets,
    last: () => sockets[sockets.length - 1],
    factory: (url: string) => {
      const s = new FakeSocket(url);
      sockets.push(s);
      return s;
    }
  };
}

export const EVENT = {
  id: 'a'.repeat(64),
  pubkey: 'b'.repeat(64),
  created_at: 1700000000,
  kind: 1,
  tags: [],
  content: 'hi',
  sig: 'c'.repeat(128)
};

export function eventWithId(ch: string) {
  return { ...EVENT, id: ch.repeat(64) };
}
