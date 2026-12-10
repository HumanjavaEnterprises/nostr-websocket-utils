/**
 * @file NIP-01 event id + BIP-340 signature verification
 * @module core/verify
 *
 * Shape check (own properties, lowercase hex) followed by nostr-crypto-utils'
 * `verifySignature`, which recomputes the id and verifies the signature. Never
 * throws and never logs.
 */

import { verifySignature } from 'nostr-crypto-utils';
import type { SignedNostrEvent } from 'nostr-crypto-utils';
import { validateEventShape } from '../nips/nip-01.js';

/**
 * Verify an event's shape, id and signature. Resolves `false` for anything
 * that is not a correctly signed NIP-01 event.
 */
export async function verifyEvent(event: unknown): Promise<boolean> {
  if (!validateEventShape(event).valid) return false;
  try {
    return (await verifySignature(event as SignedNostrEvent)) === true;
  } catch {
    return false;
  }
}
