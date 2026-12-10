/**
 * @file Strict validation of inbound relay -> client frames (NIP-01, NIP-42, NIP-45)
 * @module core/relay-message
 *
 * Every frame a relay sends is untrusted. `parseRelayMessage` parses it once
 * and checks it against the exact NIP shape for its type. These checks are
 * shape-only and synchronous; the client additionally verifies the id and
 * signature of EVENT payloads (see `verifyEvent`) before user code sees them.
 */

import { validateEventShape } from '../nips/nip-01.js';
import type { NostrEvent } from '../types/events.js';

const HEX_64 = /^[0-9a-f]{64}$/;

/** ["EVENT", <subscription_id>, <event>] */
export type RelayEventMessage = ['EVENT', string, NostrEvent];
/** ["OK", <event_id>, <accepted>, <message>] */
export type RelayOkMessage = ['OK', string, boolean, string];
/** ["EOSE", <subscription_id>] */
export type RelayEoseMessage = ['EOSE', string];
/** ["CLOSED", <subscription_id>, <message>] */
export type RelayClosedMessage = ['CLOSED', string, string];
/** ["NOTICE", <message>] */
export type RelayNoticeMessage = ['NOTICE', string];
/** ["AUTH", <challenge>] (NIP-42) */
export type RelayAuthMessage = ['AUTH', string];
/** ["COUNT", <subscription_id>, {count, approximate?}] (NIP-45) */
export type RelayCountMessage = ['COUNT', string, { count: number; approximate?: boolean }];

/** A validated relay -> client frame. */
export type RelayMessage =
  | RelayEventMessage
  | RelayOkMessage
  | RelayEoseMessage
  | RelayClosedMessage
  | RelayNoticeMessage
  | RelayAuthMessage
  | RelayCountMessage;

export type ParseRelayMessageResult =
  | { ok: true; message: RelayMessage }
  | { ok: false; reason: string };

function own(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function isSubId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 64;
}

/**
 * Validate the shape of an already-parsed relay -> client frame (no signature check).
 * Unknown types and client -> relay types (REQ, CLOSE) are rejected.
 */
export function validateRelayMessage(frame: unknown): ParseRelayMessageResult {
  if (!Array.isArray(frame) || frame.length === 0 || typeof frame[0] !== 'string') {
    return { ok: false, reason: 'frame is not a JSON array with a string type' };
  }

  const type = frame[0];

  switch (type) {
    case 'EVENT': {
      if (frame.length !== 3) return { ok: false, reason: 'EVENT must have 3 elements' };
      if (!isSubId(frame[1])) return { ok: false, reason: 'EVENT subscription id must be a non-empty string' };
      const shape = validateEventShape(frame[2]);
      if (!shape.valid) return { ok: false, reason: `EVENT payload: ${shape.error}` };
      return { ok: true, message: frame as RelayEventMessage };
    }

    case 'OK': {
      if (frame.length !== 4) return { ok: false, reason: 'OK must have 4 elements' };
      if (typeof frame[1] !== 'string' || !HEX_64.test(frame[1])) {
        return { ok: false, reason: 'OK event id must be 64-char lowercase hex' };
      }
      if (typeof frame[2] !== 'boolean') return { ok: false, reason: 'OK status must be a boolean' };
      if (typeof frame[3] !== 'string') return { ok: false, reason: 'OK message must be a string' };
      return { ok: true, message: frame as RelayOkMessage };
    }

    case 'EOSE': {
      if (frame.length !== 2 || !isSubId(frame[1])) {
        return { ok: false, reason: 'EOSE must be ["EOSE", <subscription_id>]' };
      }
      return { ok: true, message: frame as RelayEoseMessage };
    }

    case 'CLOSED': {
      if (frame.length !== 3 || !isSubId(frame[1]) || typeof frame[2] !== 'string') {
        return { ok: false, reason: 'CLOSED must be ["CLOSED", <subscription_id>, <message>]' };
      }
      return { ok: true, message: frame as RelayClosedMessage };
    }

    case 'NOTICE': {
      if (frame.length !== 2 || typeof frame[1] !== 'string') {
        return { ok: false, reason: 'NOTICE must be ["NOTICE", <message>]' };
      }
      return { ok: true, message: frame as RelayNoticeMessage };
    }

    case 'AUTH': {
      if (frame.length !== 2 || typeof frame[1] !== 'string') {
        return { ok: false, reason: 'AUTH must be ["AUTH", <challenge string>]' };
      }
      return { ok: true, message: frame as RelayAuthMessage };
    }

    case 'COUNT': {
      const body = frame[2];
      if (
        frame.length !== 3 ||
        !isSubId(frame[1]) ||
        typeof body !== 'object' ||
        body === null ||
        Array.isArray(body) ||
        !own(body, 'count') ||
        typeof (body as { count: unknown }).count !== 'number' ||
        !Number.isInteger((body as { count: number }).count) ||
        (body as { count: number }).count < 0 ||
        (own(body, 'approximate') && typeof (body as { approximate: unknown }).approximate !== 'boolean')
      ) {
        return { ok: false, reason: 'COUNT must be ["COUNT", <subscription_id>, {"count": <int>}]' };
      }
      return { ok: true, message: frame as RelayCountMessage };
    }

    default:
      return { ok: false, reason: 'unknown relay message type' };
  }
}

/**
 * Parse a raw text frame from a relay and validate it (see `validateRelayMessage`).
 * Never throws.
 */
export function parseRelayMessage(raw: unknown): ParseRelayMessageResult {
  if (typeof raw !== 'string') return { ok: false, reason: 'frame is not text' };
  let frame: unknown;
  try {
    frame = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'frame is not valid JSON' };
  }
  return validateRelayMessage(frame);
}
