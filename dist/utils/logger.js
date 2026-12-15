/**
 * @file Logger utility. Platform-free: no pino, no process.env.
 * Inject any pino-compatible logger; the default is silent.
 * @module utils/logger
 */
const noop = () => { };
/** A logger that discards everything (the library default). */
export const silentLogger = { debug: noop, info: noop, warn: noop, error: noop };
const ORDER = { debug: 10, info: 20, warn: 30, error: 40, silent: 99 };
/**
 * A console-backed logger at or above `level`. Works in browsers, workers and Node.
 */
export function consoleLogger(level = 'info', name) {
    const make = (lvl) => {
        if (ORDER[lvl] < ORDER[level])
            return noop;
        return (objOrMsg, msg) => {
            const prefix = name ? `[${name}]` : '[nostr-websocket-utils]';
            if (msg !== undefined)
                console[lvl](prefix, msg, objOrMsg);
            else
                console[lvl](prefix, objOrMsg);
        };
    };
    return { debug: make('debug'), info: make('info'), warn: make('warn'), error: make('error') };
}
/**
 * Create a logger for a component. Returns the silent logger; inject your own
 * logger through component options to see output.
 */
export function createLogger(_name) {
    return silentLogger;
}
/** Alias of {@link createLogger}, kept for 0.5.x compatibility. */
export function getLogger(component) {
    return createLogger(component);
}
