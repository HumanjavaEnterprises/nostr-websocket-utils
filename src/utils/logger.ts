/**
 * @file Logger utility. Platform-free: no pino, no process.env.
 * Inject any pino-compatible logger; the default is silent.
 * @module utils/logger
 */

import type { Logger, LogFn } from '../types/logger.js';

const noop: LogFn = () => {};

/** A logger that discards everything (the library default). */
export const silentLogger: Logger = { debug: noop, info: noop, warn: noop, error: noop };

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';
const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40, silent: 99 };

/**
 * A console-backed logger at or above `level`. Works in browsers, workers and Node.
 */
export function consoleLogger(level: LogLevel = 'info', name?: string): Logger {
  const make = (lvl: Exclude<LogLevel, 'silent'>): LogFn => {
    if (ORDER[lvl] < ORDER[level]) return noop;
    return (objOrMsg, msg) => {
      const prefix = name ? `[${name}]` : '[nostr-websocket-utils]';
      if (msg !== undefined) console[lvl](prefix, msg, objOrMsg);
      else console[lvl](prefix, objOrMsg);
    };
  };
  return { debug: make('debug'), info: make('info'), warn: make('warn'), error: make('error') };
}

/**
 * Create a logger for a component. Returns the silent logger; inject your own
 * logger through component options to see output.
 */
export function createLogger(_name?: string): Logger {
  return silentLogger;
}

/** Alias of {@link createLogger}, kept for 0.5.x compatibility. */
export function getLogger(component?: string): Logger {
  return createLogger(component);
}

export type { Logger };
