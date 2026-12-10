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

import { getLogger } from '../utils/logger.js';
import type { NostrWSMessage, NostrEvent } from '../types/messages.js';
import { MESSAGE_TYPES } from '../types/messages.js';

const logger = getLogger('NIP-01');

const HEX_64 = /^[0-9a-f]{64}$/;
const HEX_128 = /^[0-9a-f]{128}$/;

interface NostrEventValidationResult {
  valid: boolean;
  error?: string;
}

/** Real NIP wire message types (internal PING/PONG/error are not wire types). */
const WIRE_TYPES: ReadonlySet<string> = new Set([
  MESSAGE_TYPES.EVENT,
  MESSAGE_TYPES.REQ,
  MESSAGE_TYPES.CLOSE,
  MESSAGE_TYPES.CLOSED,
  MESSAGE_TYPES.NOTICE,
  MESSAGE_TYPES.EOSE,
  MESSAGE_TYPES.OK,
  MESSAGE_TYPES.AUTH,
  MESSAGE_TYPES.COUNT,
]);

/** True for a non-null, non-array plain object. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

/**
 * Validates the SHAPE of a message according to NIP-01 wire specifications
 * (it never verifies signatures; see `verifyEvent` / `validateRelayMessage`).
 * Accepts both client->relay messages (EVENT / REQ / CLOSE / AUTH / COUNT) and
 * relay->client messages (EVENT / NOTICE / EOSE / OK / CLOSED / AUTH / COUNT).
 * Unknown types, including inherited property names such as `toString` or
 * `__proto__`, are rejected.
 */
export function validateMessage(message: NostrWSMessage): boolean {
  if (!message || !Array.isArray(message)) {
    logger.debug('Invalid message format');
    return false;
  }

  const type = message[0] as unknown;

  if (typeof type !== 'string' || !WIRE_TYPES.has(type)) {
    logger.debug('Invalid message type');
    return false;
  }

  switch (type) {
    case MESSAGE_TYPES.EVENT:
      // ["EVENT", <event>] (client->relay) or ["EVENT", <subId>, <event>] (relay->client)
      if (message.length === 3) {
        return isNonEmptyString(message[1]) && validateEventShape(message[2]).valid;
      }
      return message.length === 2 && validateEventShape(message[1]).valid;

    case MESSAGE_TYPES.REQ:
      return validateReqMessage(message);

    case MESSAGE_TYPES.CLOSE:
      return message.length === 2 && validateCloseMessage(message);

    case MESSAGE_TYPES.NOTICE:
      // ["NOTICE", <message>]
      return message.length === 2 && typeof message[1] === 'string';

    case MESSAGE_TYPES.EOSE:
      // ["EOSE", <subId>]
      return message.length === 2 && isNonEmptyString(message[1]);

    case MESSAGE_TYPES.OK:
      // ["OK", <eventId>, <boolean>, <message>]
      return (
        message.length <= 4 &&
        typeof message[1] === 'string' &&
        typeof message[2] === 'boolean' &&
        (message[3] === undefined || typeof message[3] === 'string')
      );

    case MESSAGE_TYPES.CLOSED:
      // ["CLOSED", <subId>, <message>]
      return (
        message.length <= 3 &&
        isNonEmptyString(message[1]) &&
        (message[2] === undefined || typeof message[2] === 'string')
      );

    case MESSAGE_TYPES.AUTH:
      // NIP-42: ["AUTH", <challenge string>] (relay->client) or
      //         ["AUTH", <signed kind-22242 event>] (client->relay)
      if (message.length !== 2) return false;
      if (typeof message[1] === 'string') return true;
      return validateEventShape(message[1]).valid && (message[1] as { kind: number }).kind === 22242;

    case MESSAGE_TYPES.COUNT: {
      // NIP-45: ["COUNT", <subId>, <filter>...] (client->relay) or
      //         ["COUNT", <subId>, {"count": <int>, "approximate"?: <bool>}] (relay->client)
      if (!isNonEmptyString(message[1]) || message.length < 3) return false;
      return message.slice(2).every(isPlainObject);
    }

    default:
      return false;
  }
}

/**
 * Creates an EVENT message: ["EVENT", <event>]
 */
export function createEventMessage(event: NostrEvent): NostrWSMessage {
  return [MESSAGE_TYPES.EVENT, event];
}

/**
 * Creates a REQ message: ["REQ", <subscriptionId>, <filter1>, <filter2>, ...]
 */
export function createReqMessage(
  subscriptionId: string,
  filters: Array<Record<string, unknown>>
): NostrWSMessage {
  return [MESSAGE_TYPES.REQ, subscriptionId, ...filters];
}

/**
 * Creates a CLOSE message: ["CLOSE", <subscriptionId>]
 */
export function createCloseMessage(subscriptionId: string): NostrWSMessage {
  return [MESSAGE_TYPES.CLOSE, subscriptionId];
}

/**
 * Creates a NOTICE message: ["NOTICE", <message>]
 */
export function createNoticeMessage(message: string): NostrWSMessage {
  return [MESSAGE_TYPES.NOTICE, message];
}

const EVENT_FIELDS = ['id', 'pubkey', 'created_at', 'kind', 'tags', 'content', 'sig'] as const;

/**
 * Validates the SHAPE of a Nostr event according to NIP-01. It does NOT verify
 * the id hash or the signature — use `verifyEvent` for that.
 * Uses own-property checks and strict type checks (never truthiness) so valid
 * kind:0, empty-content and created_at:0 events pass, enforces lowercase hex
 * on id/pubkey/sig, and requires every tag element to be a string.
 */
export function validateEventShape(event: unknown): NostrEventValidationResult {
  if (!isPlainObject(event)) {
    return { valid: false, error: 'Event must be an object' };
  }

  for (const field of EVENT_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(event, field)) {
      return { valid: false, error: `Event is missing own property "${field}"` };
    }
  }

  const typedEvent = event as Record<(typeof EVENT_FIELDS)[number], unknown>;

  if (typeof typedEvent.id !== 'string' || !HEX_64.test(typedEvent.id)) {
    return { valid: false, error: 'Event id must be 64-char lowercase hex' };
  }

  if (typeof typedEvent.pubkey !== 'string' || !HEX_64.test(typedEvent.pubkey)) {
    return { valid: false, error: 'Event pubkey must be 64-char lowercase hex' };
  }

  if (
    typeof typedEvent.created_at !== 'number' ||
    !Number.isInteger(typedEvent.created_at) ||
    typedEvent.created_at < 0
  ) {
    return { valid: false, error: 'Event must have a non-negative integer created_at' };
  }

  if (
    typeof typedEvent.kind !== 'number' ||
    !Number.isInteger(typedEvent.kind) ||
    typedEvent.kind < 0 ||
    typedEvent.kind > 65535
  ) {
    return { valid: false, error: 'Event kind must be an integer between 0 and 65535' };
  }

  if (!Array.isArray(typedEvent.tags)) {
    return { valid: false, error: 'Event must have an array of tags' };
  }

  if (typeof typedEvent.content !== 'string') {
    return { valid: false, error: 'Event content must be a string' };
  }

  if (typeof typedEvent.sig !== 'string' || !HEX_128.test(typedEvent.sig)) {
    return { valid: false, error: 'Event sig must be 128-char lowercase hex' };
  }

  // Validate tag structure: non-empty arrays of strings.
  for (const tag of typedEvent.tags) {
    if (!Array.isArray(tag) || tag.length === 0) {
      return { valid: false, error: 'Each tag must be a non-empty array' };
    }

    for (const element of tag) {
      if (typeof element !== 'string') {
        return { valid: false, error: 'Every tag element must be a string' };
      }
    }
  }

  return { valid: true };
}

/**
 * @deprecated Shape-only check; the name suggested full validation. Use
 * `validateEventShape` (same behaviour) or `verifyEvent` (shape + id + sig).
 */
export function validateEvent(event: NostrEvent | unknown): NostrEventValidationResult {
  return validateEventShape(event);
}

// Private helper functions

/**
 * Validates a positional REQ: ["REQ", <subId:string>, <filter:object>, ...]
 */
function validateReqMessage(message: NostrWSMessage): boolean {
  const subscriptionId = message[1];

  if (typeof subscriptionId !== 'string' || subscriptionId.length === 0) {
    logger.debug('Invalid subscription id');
    return false;
  }

  const filters = message.slice(2);
  if (filters.length === 0) {
    logger.debug('REQ must carry at least one filter');
    return false;
  }

  for (const filter of filters) {
    if (!isPlainObject(filter)) {
      logger.debug('Invalid filter format');
      return false;
    }
  }

  return true;
}

/**
 * Validates a positional CLOSE: ["CLOSE", <subId:string>]
 */
function validateCloseMessage(message: NostrWSMessage): boolean {
  const subscriptionId = message[1];

  if (typeof subscriptionId !== 'string' || subscriptionId.length === 0) {
    logger.debug('Invalid subscription id');
    return false;
  }

  return true;
}
