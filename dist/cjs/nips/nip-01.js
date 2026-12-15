"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateMessage = validateMessage;
exports.createEventMessage = createEventMessage;
exports.createReqMessage = createReqMessage;
exports.createCloseMessage = createCloseMessage;
exports.createNoticeMessage = createNoticeMessage;
exports.validateEventShape = validateEventShape;
exports.validateEvent = validateEvent;
const logger_js_1 = require("../utils/logger.js");
const messages_js_1 = require("../types/messages.js");
const logger = (0, logger_js_1.getLogger)('NIP-01');
const HEX_64 = /^[0-9a-f]{64}$/;
const HEX_128 = /^[0-9a-f]{128}$/;
/** Real NIP wire message types (internal PING/PONG/error are not wire types). */
const WIRE_TYPES = new Set([
    messages_js_1.MESSAGE_TYPES.EVENT,
    messages_js_1.MESSAGE_TYPES.REQ,
    messages_js_1.MESSAGE_TYPES.CLOSE,
    messages_js_1.MESSAGE_TYPES.CLOSED,
    messages_js_1.MESSAGE_TYPES.NOTICE,
    messages_js_1.MESSAGE_TYPES.EOSE,
    messages_js_1.MESSAGE_TYPES.OK,
    messages_js_1.MESSAGE_TYPES.AUTH,
    messages_js_1.MESSAGE_TYPES.COUNT,
]);
/** True for a non-null, non-array plain object. */
function isPlainObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isNonEmptyString(value) {
    return typeof value === 'string' && value.length > 0;
}
/**
 * Validates the SHAPE of a message according to NIP-01 wire specifications
 * (it never verifies signatures; see `verifyEvent`).
 * Accepts both client->relay messages (EVENT / REQ / CLOSE / AUTH / COUNT) and
 * relay->client messages (EVENT / NOTICE / EOSE / OK / CLOSED / AUTH / COUNT).
 * Unknown types, including inherited property names such as `toString` or
 * `__proto__`, are rejected.
 */
function validateMessage(message) {
    if (!message || !Array.isArray(message)) {
        logger.debug('Invalid message format');
        return false;
    }
    const type = message[0];
    if (typeof type !== 'string' || !WIRE_TYPES.has(type)) {
        logger.debug('Invalid message type');
        return false;
    }
    switch (type) {
        case messages_js_1.MESSAGE_TYPES.EVENT:
            // ["EVENT", <event>] (client->relay) or ["EVENT", <subId>, <event>] (relay->client)
            if (message.length === 3) {
                return isNonEmptyString(message[1]) && validateEventShape(message[2]).valid;
            }
            return message.length === 2 && validateEventShape(message[1]).valid;
        case messages_js_1.MESSAGE_TYPES.REQ:
            return validateReqMessage(message);
        case messages_js_1.MESSAGE_TYPES.CLOSE:
            return message.length === 2 && validateCloseMessage(message);
        case messages_js_1.MESSAGE_TYPES.NOTICE:
            // ["NOTICE", <message>]
            return message.length === 2 && typeof message[1] === 'string';
        case messages_js_1.MESSAGE_TYPES.EOSE:
            // ["EOSE", <subId>]
            return message.length === 2 && isNonEmptyString(message[1]);
        case messages_js_1.MESSAGE_TYPES.OK:
            // ["OK", <eventId>, <boolean>, <message>]
            return (message.length <= 4 &&
                typeof message[1] === 'string' &&
                typeof message[2] === 'boolean' &&
                (message[3] === undefined || typeof message[3] === 'string'));
        case messages_js_1.MESSAGE_TYPES.CLOSED:
            // ["CLOSED", <subId>, <message>]
            return (message.length <= 3 &&
                isNonEmptyString(message[1]) &&
                (message[2] === undefined || typeof message[2] === 'string'));
        case messages_js_1.MESSAGE_TYPES.AUTH:
            // NIP-42: ["AUTH", <challenge string>] (relay->client) or
            //         ["AUTH", <signed kind-22242 event>] (client->relay)
            if (message.length !== 2)
                return false;
            if (typeof message[1] === 'string')
                return true;
            return validateEventShape(message[1]).valid && message[1].kind === 22242;
        case messages_js_1.MESSAGE_TYPES.COUNT: {
            // NIP-45: ["COUNT", <subId>, <filter>...] (client->relay) or
            //         ["COUNT", <subId>, {"count": <int>, "approximate"?: <bool>}] (relay->client)
            if (!isNonEmptyString(message[1]) || message.length < 3)
                return false;
            return message.slice(2).every(isPlainObject);
        }
        default:
            return false;
    }
}
/**
 * Creates an EVENT message: ["EVENT", <event>]
 */
function createEventMessage(event) {
    return [messages_js_1.MESSAGE_TYPES.EVENT, event];
}
/**
 * Creates a REQ message: ["REQ", <subscriptionId>, <filter1>, <filter2>, ...]
 */
function createReqMessage(subscriptionId, filters) {
    return [messages_js_1.MESSAGE_TYPES.REQ, subscriptionId, ...filters];
}
/**
 * Creates a CLOSE message: ["CLOSE", <subscriptionId>]
 */
function createCloseMessage(subscriptionId) {
    return [messages_js_1.MESSAGE_TYPES.CLOSE, subscriptionId];
}
/**
 * Creates a NOTICE message: ["NOTICE", <message>]
 */
function createNoticeMessage(message) {
    return [messages_js_1.MESSAGE_TYPES.NOTICE, message];
}
const EVENT_FIELDS = ['id', 'pubkey', 'created_at', 'kind', 'tags', 'content', 'sig'];
/**
 * Validates the SHAPE of a Nostr event according to NIP-01. It does NOT verify
 * the id hash or the signature; use `verifyEvent` for that.
 * Uses own-property checks and strict type checks (never truthiness) so valid
 * kind:0, empty-content and created_at:0 events pass, enforces lowercase hex
 * on id/pubkey/sig, and requires every tag element to be a string.
 */
function validateEventShape(event) {
    if (!isPlainObject(event)) {
        return { valid: false, error: 'Event must be an object' };
    }
    for (const field of EVENT_FIELDS) {
        if (!Object.prototype.hasOwnProperty.call(event, field)) {
            return { valid: false, error: `Event is missing own property "${field}"` };
        }
    }
    const typedEvent = event;
    if (typeof typedEvent.id !== 'string' || !HEX_64.test(typedEvent.id)) {
        return { valid: false, error: 'Event id must be 64-char lowercase hex' };
    }
    if (typeof typedEvent.pubkey !== 'string' || !HEX_64.test(typedEvent.pubkey)) {
        return { valid: false, error: 'Event pubkey must be 64-char lowercase hex' };
    }
    if (typeof typedEvent.created_at !== 'number' ||
        !Number.isInteger(typedEvent.created_at) ||
        typedEvent.created_at < 0) {
        return { valid: false, error: 'Event must have a non-negative integer created_at' };
    }
    if (typeof typedEvent.kind !== 'number' ||
        !Number.isInteger(typedEvent.kind) ||
        typedEvent.kind < 0 ||
        typedEvent.kind > 65535) {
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
function validateEvent(event) {
    return validateEventShape(event);
}
// Private helper functions
/**
 * Validates a positional REQ: ["REQ", <subId:string>, <filter:object>, ...]
 */
function validateReqMessage(message) {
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
function validateCloseMessage(message) {
    const subscriptionId = message[1];
    if (typeof subscriptionId !== 'string' || subscriptionId.length === 0) {
        logger.debug('Invalid subscription id');
        return false;
    }
    return true;
}
