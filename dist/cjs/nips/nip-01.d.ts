/**
 * @file NIP-01: Basic protocol flow implementation
 * @module nips/nip-01
 * @see https://github.com/nostr-protocol/nips/blob/master/01.md
 *
 * All builders emit spec-shaped positional arrays exactly as they appear on the
 * wire, e.g. ["REQ", <subId>, <filter1>, <filter2>...], ["CLOSE", <subId>],
 * ["NOTICE", <message>]. Do NOT wrap arguments in an object — real relays
 * (strfry / nostream / Damus-compatible) reject the object form.
 */
import type { NostrWSMessage, NostrEvent } from '../types/messages.js';
interface NostrEventValidationResult {
    valid: boolean;
    error?: string;
}
/**
 * Validates the SHAPE of a message according to NIP-01 wire specifications
 * (it never verifies signatures; see `verifyEvent`).
 * Accepts both client->relay messages (EVENT / REQ / CLOSE / AUTH / COUNT) and
 * relay->client messages (EVENT / NOTICE / EOSE / OK / CLOSED / AUTH / COUNT).
 * Unknown types, including inherited property names such as `toString` or
 * `__proto__`, are rejected.
 */
export declare function validateMessage(message: NostrWSMessage): boolean;
/**
 * Creates an EVENT message: ["EVENT", <event>]
 */
export declare function createEventMessage(event: NostrEvent): NostrWSMessage;
/**
 * Creates a REQ message: ["REQ", <subscriptionId>, <filter1>, <filter2>, ...]
 */
export declare function createReqMessage(subscriptionId: string, filters: Array<Record<string, unknown>>): NostrWSMessage;
/**
 * Creates a CLOSE message: ["CLOSE", <subscriptionId>]
 */
export declare function createCloseMessage(subscriptionId: string): NostrWSMessage;
/**
 * Creates a NOTICE message: ["NOTICE", <message>]
 */
export declare function createNoticeMessage(message: string): NostrWSMessage;
/**
 * Validates the SHAPE of a Nostr event according to NIP-01. It does NOT verify
 * the id hash or the signature; use `verifyEvent` for that.
 * Uses own-property checks and strict type checks (never truthiness) so valid
 * kind:0, empty-content and created_at:0 events pass, enforces lowercase hex
 * on id/pubkey/sig, and requires every tag element to be a string.
 */
export declare function validateEventShape(event: unknown): NostrEventValidationResult;
/**
 * @deprecated Shape-only check; the name suggested full validation. Use
 * `validateEventShape` (same behaviour) or `verifyEvent` (shape + id + sig).
 */
export declare function validateEvent(event: NostrEvent | unknown): NostrEventValidationResult;
export {};
