/**
 * @file Logger utility. Platform-free: no pino, no process.env.
 * Inject any pino-compatible logger; the default is silent.
 * @module utils/logger
 */
import type { Logger } from '../types/logger.js';
/** A logger that discards everything (the library default). */
export declare const silentLogger: Logger;
export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';
/**
 * A console-backed logger at or above `level`. Works in browsers, workers and Node.
 */
export declare function consoleLogger(level?: LogLevel, name?: string): Logger;
/**
 * Create a logger for a component. Returns the silent logger; inject your own
 * logger through component options to see output.
 */
export declare function createLogger(_name?: string): Logger;
/** Alias of {@link createLogger}, kept for 0.5.x compatibility. */
export declare function getLogger(component?: string): Logger;
export type { Logger };
