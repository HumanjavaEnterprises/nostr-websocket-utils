/**
 * @file Tiny typed event emitter (no Node `events`).
 * @module relay/emitter
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type EventMap = Record<string, (...args: any[]) => void>;

export class Emitter<E extends EventMap> {
  private readonly listeners = new Map<keyof E, Set<E[keyof E]>>();

  /** Add a listener. Returns a function that removes it. */
  on<K extends keyof E>(event: K, fn: E[K]): () => void {
    let set = this.listeners.get(event);
    if (!set) this.listeners.set(event, (set = new Set()));
    set.add(fn);
    return () => {
      set.delete(fn);
    };
  }

  protected emit<K extends keyof E>(event: K, ...args: Parameters<E[K]>): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      try {
        // An async listener's rejection must not become an unhandled rejection.
        const result: unknown = fn(...args);
        if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
          (result as PromiseLike<unknown>).then(undefined, () => {});
        }
      } catch {
        // A throwing listener must not break the connection loop.
      }
    }
  }

  protected removeAllListeners(): void {
    this.listeners.clear();
  }
}
