"use strict";
/**
 * @file NIP-13: Proof of Work
 * @module nips/nip-13
 * @see https://github.com/nostr-protocol/nips/blob/master/13.md
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.countLeadingZeroBits = countLeadingZeroBits;
exports.calculatePowEventId = calculatePowEventId;
exports.validateEventPoW = validateEventPoW;
exports.createDifficultyCalculator = createDifficultyCalculator;
exports.createPowRateLimiter = createPowRateLimiter;
const sha2_js_1 = require("@noble/hashes/sha2.js");
const utils_js_1 = require("@noble/hashes/utils.js");
/**
 * Calculates the number of leading zero bits in a hex string
 * @param hex - Hex string to check
 * @returns {number} Number of leading zero bits
 */
function countLeadingZeroBits(hex) {
    let count = 0;
    for (const char of hex) {
        const nibble = parseInt(char, 16);
        if (nibble === 0) {
            count += 4;
        }
        else {
            count += Math.clz32(nibble) - 28;
            break;
        }
    }
    return count;
}
/**
 * Computes the NIP-01 event id (sha256 of [0,pubkey,created_at,kind,tags,content]).
 */
function computeEventId(event) {
    const serialized = JSON.stringify([
        0,
        event.pubkey,
        event.created_at,
        event.kind,
        event.tags,
        event.content
    ]);
    return (0, utils_js_1.bytesToHex)((0, sha2_js_1.sha256)((0, utils_js_1.utf8ToBytes)(serialized)));
}
/**
 * Mines proof of work for an event per NIP-13: the nonce lives in a
 * ["nonce", "<n>", "<target>"] tag inside the standard NIP-01 id preimage.
 * @param event - Event object without id (must have pubkey/created_at/kind/tags/content)
 * @param targetDifficulty - Target number of leading zero bits
 * @param maxAttempts - Maximum number of attempts
 * @returns {Promise<PowResult>} The mined id, winning nonce, and committed tags
 */
async function calculatePowEventId(event, targetDifficulty, maxAttempts = 1000000) {
    const baseTags = Array.isArray(event.tags)
        ? event.tags.filter(tag => tag[0] !== 'nonce')
        : [];
    let nonce = 0;
    while (nonce < maxAttempts) {
        const tags = [
            ...baseTags,
            ['nonce', String(nonce), String(targetDifficulty)]
        ];
        const id = computeEventId({
            pubkey: event.pubkey,
            created_at: event.created_at,
            kind: event.kind,
            tags,
            content: event.content
        });
        if (countLeadingZeroBits(id) >= targetDifficulty) {
            return { id, nonce, tags };
        }
        nonce++;
    }
    throw new Error('Failed to find proof of work within maximum attempts');
}
/**
 * Validates proof of work for an event
 * @param message - Message containing event
 * @param minDifficulty - Minimum required difficulty
 * @param logger - Logger instance
 * @returns {boolean} True if proof of work is valid
 */
function validateEventPoW(message, minDifficulty, logger) {
    try {
        if (!Array.isArray(message) || message[0] !== 'EVENT') {
            return true; // Not an event message
        }
        const event = message[1];
        if (!event.id || typeof event.id !== 'string') {
            logger.debug('Missing event ID');
            return false;
        }
        // Recompute the id from the event's own fields — never trust a claimed id
        // (a forger could otherwise just set id="0000...").
        const recomputedId = computeEventId({
            pubkey: event.pubkey,
            created_at: event.created_at,
            kind: event.kind,
            tags: event.tags,
            content: event.content
        });
        if (recomputedId !== event.id) {
            logger.debug('Event id does not match its content');
            return false;
        }
        // Calculate difficulty from the verified id
        const difficulty = countLeadingZeroBits(recomputedId);
        return difficulty >= minDifficulty;
    }
    catch (error) {
        logger.error({ error }, 'Error validating proof of work');
        return false;
    }
}
/**
 * Creates a default difficulty calculator
 * @param baseDifficulty - Base difficulty for all events
 * @param contentMultiplier - Multiplier based on content length
 * @returns {DifficultyCalculator} Difficulty calculator
 */
function createDifficultyCalculator(baseDifficulty = 8, contentMultiplier = 0.001) {
    return {
        calculateRequiredDifficulty(event) {
            let difficulty = baseDifficulty;
            // Increase difficulty for larger content
            if (typeof event.content === 'string') {
                difficulty += Math.floor(event.content.length * contentMultiplier);
            }
            // Increase difficulty for certain event kinds
            const kind = event.kind;
            if (kind >= 1000) {
                difficulty += 4; // Higher difficulty for application-specific events
            }
            return difficulty;
        }
    };
}
/**
 * Creates a default PoW rate limiter
 * @param windowSeconds - Time window for rate limiting
 * @param maxDifficulty - Maximum cumulative difficulty per window
 * @returns {PowRateLimiter} Rate limiter
 */
function createPowRateLimiter(windowSeconds = 3600, maxDifficulty = 100) {
    const difficulties = new Map();
    return {
        shouldRateLimit(pubkey, currentTime) {
            const events = difficulties.get(pubkey) || [];
            // Remove old events
            const validEvents = events.filter(([time]) => currentTime - time < windowSeconds);
            // Calculate cumulative difficulty
            const totalDifficulty = validEvents.reduce((sum, [, diff]) => sum + diff, 0);
            return totalDifficulty >= maxDifficulty;
        },
        recordEvent(pubkey, difficulty, currentTime) {
            const events = difficulties.get(pubkey) || [];
            events.push([currentTime, difficulty]);
            difficulties.set(pubkey, events);
        }
    };
}
