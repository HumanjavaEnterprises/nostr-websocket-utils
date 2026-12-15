import { vi } from 'vitest';
import type { Logger } from '../types/logger';

export const createMockLogger = (): Logger => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn()
});
