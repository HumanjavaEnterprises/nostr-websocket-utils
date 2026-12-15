/**
 * @file Tiny typed event emitter (no Node `events`).
 * @module relay/emitter
 */
export type EventMap = Record<string, (...args: any[]) => void>;
export declare class Emitter<E extends EventMap> {
    private readonly listeners;
    /** Add a listener. Returns a function that removes it. */
    on<K extends keyof E>(event: K, fn: E[K]): () => void;
    protected emit<K extends keyof E>(event: K, ...args: Parameters<E[K]>): void;
    protected removeAllListeners(): void;
}
