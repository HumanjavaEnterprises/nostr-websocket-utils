/**
 * @file Logger utility
 * @module utils/logger
 *
 * A tiny, dependency-free logger. It never reads `process` / environment
 * variables and never writes files, so it is safe in browsers, workers and
 * Node alike. The default level is `warn`, so the library is quiet unless
 * something is actually wrong. Pass your own logger (pino, winston, console,
 * ...) through the `logger` option of the client/server to change that; any
 * object with `debug/info/warn/error(objOrMsg, msg?)` methods works.
 */

/** Log levels, lowest to highest. `silent` disables output. */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

type LogFn = (objOrMsg: unknown, msg?: string, ...args: unknown[]) => void;

/**
 * Minimal structural logger interface. A pino logger satisfies it.
 */
export interface Logger {
  debug: LogFn;
  info: LogFn;
  warn: LogFn;
  error: LogFn;
  child?: (bindings: Record<string, unknown>) => Logger;
}

const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

/**
 * Create a console-backed logger.
 * @param name Name shown as a prefix on every line
 * @param level Minimum level to print (default `warn`)
 */
export function createLogger(name: string, level: LogLevel = 'warn'): Logger {
  const threshold = ORDER[level] ?? ORDER.warn;
  const make = (lvl: Exclude<LogLevel, 'silent'>): LogFn => {
    return (objOrMsg: unknown, msg?: string, ...args: unknown[]) => {
      if (ORDER[lvl] < threshold) return;
      const out = (console[lvl] ?? console.log).bind(console);
      if (typeof objOrMsg === 'string') {
        out(`[${name}] ${objOrMsg}`, ...(msg === undefined ? [] : [msg]), ...args);
      } else {
        out(`[${name}] ${msg ?? ''}`, objOrMsg, ...args);
      }
    };
  };
  return {
    debug: make('debug'),
    info: make('info'),
    warn: make('warn'),
    error: make('error'),
    child: (bindings: Record<string, unknown>) =>
      createLogger(`${name}${bindings.name ? `:${String(bindings.name)}` : ''}`, level),
  };
}

/**
 * Get a logger instance for a specific component (default level `warn`).
 * @param component Component name for the logger
 */
export function getLogger(component: string): Logger {
  return createLogger(component);
}

/**
 * Get a child logger instance (falls back to the parent if it has no `child`).
 * @param parent Parent logger instance
 * @param bindings Additional bindings for the child logger
 */
export function getChildLogger(parent: Logger, bindings: Record<string, unknown>): Logger {
  return parent.child ? parent.child(bindings) : parent;
}
