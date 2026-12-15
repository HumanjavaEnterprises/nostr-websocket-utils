"use strict";
/**
 * @file Tiny typed event emitter (no Node `events`).
 * @module relay/emitter
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.Emitter = void 0;
class Emitter {
    constructor() {
        this.listeners = new Map();
    }
    /** Add a listener. Returns a function that removes it. */
    on(event, fn) {
        let set = this.listeners.get(event);
        if (!set)
            this.listeners.set(event, (set = new Set()));
        set.add(fn);
        return () => {
            set.delete(fn);
        };
    }
    emit(event, ...args) {
        const set = this.listeners.get(event);
        if (!set)
            return;
        for (const fn of [...set]) {
            try {
                // An async listener's rejection must not become an unhandled rejection.
                const result = fn(...args);
                if (result && typeof result.then === 'function') {
                    result.then(undefined, () => { });
                }
            }
            catch {
                // A throwing listener must not break the connection loop.
            }
        }
    }
    removeAllListeners() {
        this.listeners.clear();
    }
}
exports.Emitter = Emitter;
