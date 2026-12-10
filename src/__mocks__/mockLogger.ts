import { vi } from 'vitest';
import type { Logger } from '../utils/logger';

/** A Logger whose methods are vi.fn() spies. */
export const createMockLogger = (): Logger => {
  const logger: Logger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    child: () => createMockLogger(),
  };
  return logger;
};
