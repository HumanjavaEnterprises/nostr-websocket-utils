/**
 * @file NIP-05: DNS-Based Verification
 * @module nips/nip-05
 * @see https://github.com/nostr-protocol/nips/blob/master/05.md
 */

import { fetchJson } from '../utils/http.js';
import type { Logger } from '../types/logger.js';

/**
 * NIP-05 verification result
 */
export interface NIP05VerificationResult {
  valid: boolean;
  pubkey?: string;
  relays?: string[];
  error?: string;
}

/**
 * NIP-05 verification response
 */
interface NIP05Response {
  names: Record<string, string>;
  relays?: Record<string, string[]>;
}

const NIP05_NAME = /^[a-z0-9._-]+$/;
// A DNS hostname: dot-separated labels of letters, digits and inner hyphens,
// with at least one dot. Rejects paths, queries, fragments, ports,
// credentials and IP literals' brackets.
const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;
// A last label that is all digits or 0x-hex makes WHATWG URL parse the host as
// an IPv4 number (e.g. `0x7f.1` -> 127.0.0.1); real TLDs are never numeric.
const NUMERIC_LAST_LABEL = /^(0x[0-9a-f]*|[0-9]+)$/;
const PRINTABLE_ASCII = /^[\x21-\x7e]+$/;

/**
 * Verifies a NIP-05 identifier
 * Fetches `https://<domain>/.well-known/nostr.json?name=<name>` with a timeout,
 * refusing redirects (NIP-05: fetchers MUST ignore redirects). The domain must
 * be a plain DNS hostname (no path, query, port, credentials or IP literal).
 * @param identifier - Internet identifier (user@domain.com)
 * @param pubkey - Public key to verify (hex)
 * @param logger - Logger instance
 * @param options - `timeoutMs` (default 10000)
 * @returns {Promise<NIP05VerificationResult>} Verification result
 */
export async function verifyNIP05Identifier(
  identifier: string,
  pubkey: string,
  logger: Logger,
  options: { timeoutMs?: number } = {}
): Promise<NIP05VerificationResult> {
  try {
    if (typeof identifier !== 'string') {
      return { valid: false, error: 'Invalid identifier format' };
    }
    const parts = identifier.split('@');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return {
        valid: false,
        error: 'Invalid identifier format'
      };
    }

    // Reject non-ASCII before lowercasing (toLowerCase can map non-ASCII
    // characters onto ASCII ones).
    if (!PRINTABLE_ASCII.test(parts[0]) || !PRINTABLE_ASCII.test(parts[1])) {
      return { valid: false, error: 'Invalid identifier format' };
    }

    // NIP-05: the local-part is case-insensitive and limited to a-z0-9-_.
    const name = parts[0].toLowerCase();
    const domain = parts[1].toLowerCase();
    if (!NIP05_NAME.test(name)) {
      return { valid: false, error: 'Invalid identifier name' };
    }
    const lastLabel = domain.slice(domain.lastIndexOf('.') + 1);
    if (!HOSTNAME.test(domain) || IPV4.test(domain) || NUMERIC_LAST_LABEL.test(lastLabel)) {
      return { valid: false, error: 'Invalid identifier domain' };
    }

    const url = `https://${domain}/.well-known/nostr.json?name=${encodeURIComponent(name)}`;
    // The URL parser must see exactly the host we validated (no IPv4 number
    // forms, no IDNA rewriting).
    if (new URL(url).hostname !== domain) {
      return { valid: false, error: 'Invalid identifier domain' };
    }
    const response = await fetchJson<NIP05Response>(url, {
      redirect: 'manual',
      timeoutMs: options.timeoutMs,
    });

    const names = response && typeof response === 'object' ? response.names : undefined;
    if (!names || typeof names !== 'object' || !Object.prototype.hasOwnProperty.call(names, name)) {
      return {
        valid: false,
        error: 'Name not found in well-known file'
      };
    }

    const verifiedPubkey = names[name];
    if (typeof verifiedPubkey !== 'string' || !verifiedPubkey) {
      return {
        valid: false,
        error: 'Name not found'
      };
    }

    if (verifiedPubkey !== pubkey) {
      return {
        valid: false,
        error: 'Public key mismatch'
      };
    }

    // Get associated relays if available
    const relays = response.relays && Object.prototype.hasOwnProperty.call(response.relays, verifiedPubkey)
      ? response.relays[verifiedPubkey]
      : undefined;

    return {
      valid: true,
      pubkey: verifiedPubkey,
      relays
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error(`NIP-05 verification failed: ${errorMessage}`);
    
    return {
      valid: false,
      error: errorMessage
    };
  }
}

/**
 * Creates metadata event with NIP-05 identifier
 * @param identifier - Internet identifier
 * @param metadata - Additional metadata
 * @returns {Record<string, unknown>} Metadata event content
 */
export function createNIP05Metadata(
  identifier: string,
  metadata: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    ...metadata,
    nip05: identifier
  };
}

/**
 * NIP-05 verification cache interface
 */
export interface NIP05VerificationCache {
  /**
   * Gets cached verification result
   * @param identifier - Internet identifier
   * @param pubkey - Public key
   * @returns {NIP05VerificationResult | undefined} Cached result
   */
  get(identifier: string, pubkey: string): NIP05VerificationResult | undefined;

  /**
   * Sets verification result in cache
   * @param identifier - Internet identifier
   * @param pubkey - Public key
   * @param result - Verification result
   * @param ttl - Time to live in seconds
   */
  set(
    identifier: string,
    pubkey: string,
    result: NIP05VerificationResult,
    ttl: number
  ): void;

  /**
   * Clears expired entries
   */
  cleanup(): void;
}

/**
 * Creates a NIP-05 verification cache
 * @param defaultTTL - Default TTL in seconds
 * @returns {NIP05VerificationCache} Verification cache
 */
export function createNIP05VerificationCache(
  defaultTTL: number = 3600
): NIP05VerificationCache {
  interface CacheEntry {
    result: NIP05VerificationResult;
    expiresAt: number;
  }

  const cache = new Map<string, CacheEntry>();

  function getCacheKey(identifier: string, pubkey: string): string {
    return `${identifier}:${pubkey}`;
  }

  return {
    get(identifier: string, pubkey: string): NIP05VerificationResult | undefined {
      const key = getCacheKey(identifier, pubkey);
      const entry = cache.get(key);
      
      if (!entry) return undefined;
      
      if (Date.now() > entry.expiresAt) {
        cache.delete(key);
        return undefined;
      }
      
      return entry.result;
    },

    set(
      identifier: string,
      pubkey: string,
      result: NIP05VerificationResult,
      ttl: number = defaultTTL
    ): void {
      const key = getCacheKey(identifier, pubkey);
      cache.set(key, {
        result,
        expiresAt: Date.now() + (ttl * 1000)
      });
    },

    cleanup(): void {
      const now = Date.now();
      for (const [key, entry] of cache.entries()) {
        if (now > entry.expiresAt) {
          cache.delete(key);
        }
      }
    }
  };
}

/**
 * Batch verification interface for multiple identifiers
 */
export interface NIP05BatchVerifier {
  /**
   * Adds identifier to verification queue
   * @param identifier - Internet identifier
   * @param pubkey - Public key
   */
  addToQueue(identifier: string, pubkey: string): void;

  /**
   * Verifies all queued identifiers
   * @returns {Promise<Map<string, NIP05VerificationResult>>} Verification results
   */
  verifyAll(): Promise<Map<string, NIP05VerificationResult>>;

  /**
   * Clears verification queue
   */
  clearQueue(): void;
}

/**
 * Creates a NIP-05 batch verifier
 * @param logger - Logger instance
 * @param cache - Optional verification cache
 * @returns {NIP05BatchVerifier} Batch verifier
 */
export function createNIP05BatchVerifier(
  logger: Logger,
  cache?: NIP05VerificationCache
): NIP05BatchVerifier {
  const queue = new Map<string, string>();

  return {
    addToQueue(identifier: string, pubkey: string): void {
      queue.set(identifier, pubkey);
    },

    async verifyAll(): Promise<Map<string, NIP05VerificationResult>> {
      const results = new Map<string, NIP05VerificationResult>();
      
      for (const [identifier, pubkey] of queue.entries()) {
        // Check cache first
        if (cache) {
          const cached = cache.get(identifier, pubkey);
          if (cached) {
            results.set(identifier, cached);
            continue;
          }
        }

        // Verify and cache result
        const result = await verifyNIP05Identifier(identifier, pubkey, logger);
        results.set(identifier, result);
        
        if (cache) {
          cache.set(identifier, pubkey, result, 3600);
        }
      }

      return results;
    },

    clearQueue(): void {
      queue.clear();
    }
  };
}
