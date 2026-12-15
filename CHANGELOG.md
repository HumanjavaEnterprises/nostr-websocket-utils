# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.6.0] - Unreleased

The relay client now works in browsers, phone webviews, React Native and web
workers. The 0.5.x browser bundle could not connect to a relay (it bundled a
Node-only socket), and the main entry pulled in `ws`, `pino` and Node built-ins.

### Added
- `nostr-websocket-utils/relay` subpath: `RelayConnection`, `RelayPool`, their
  types and error classes, without the crypto helpers (about 12 KB minified).
- `nostr-websocket-utils/browser` now has ESM and CommonJS exports for
  bundlers; it previously pointed only at the script-tag build and imported as
  `undefined`.
- `RelayConnection`: one relay over the platform `WebSocket` (or an injected
  `socketFactory`). Reconnect with exponential backoff and full jitter;
  subscriptions re-sent after every reconnect; stall watchdog (reconnects when
  nothing arrives for `stallTimeoutMs` while subscribed); `pause()` / `resume()`;
  connection `state` events; bounded send queue (`maxQueue`, default 100; the
  oldest queued publish is rejected with `QueueOverflowError`).
- `subscribe(filters, { onEvent, onEose, onClosed })` returning a handle with
  `close()`. `EOSE` fires `onEose` once; `CLOSED` ends the subscription and is
  not replayed; `NOTICE` and NIP-42 `AUTH` are emitted as events.
- `publish(event)` resolves with the relay's `OK` result
  `{ accepted, message, relay }`; rejects with `PublishTimeoutError`,
  `QueueOverflowError` or `ConnectionClosedError`.
- `RelayPool`: the same API across several relays, events de-duplicated by id,
  one `onEose` once every relay is done (or after `eoseTimeoutMs`), per-relay
  publish results, and `state` events carrying the relay URL.
- `consoleLogger()` and `silentLogger`; `NostrWSClientOptions.onStateChange` and
  `socketFactory`.
- `check:pkg` script (publint, attw, `npm pack --dry-run`), run on publish.
- `verifyEvent(event)`: shape check plus id and BIP-340 signature check;
  resolves `false` instead of throwing. `validateEventShape(event)` is the
  shape-only check (`validateEvent` in `nips/nip-01` stays as a deprecated alias).
- Server options `verifyEvents`, `maxSubscriptionsPerClient`, `maxBufferedBytes`,
  `maxVerificationFailures`, `maxPendingPerClient` and `handlerTimeoutMs`
  (see Fixed).
- `RelayConnection` option `maxMessageBytes` (default 512 KiB): larger inbound
  frames are dropped. `reconnect.stableMs` and `NostrWSClient`
  `stableConnectionMs` (default 5000, see Fixed).
- `new NostrWSClient(url)` accepts a single URL string; an empty list throws.
- `fetchJson(url, { headers, timeoutMs, redirect, maxBytes })`: timeout
  (default 10 s) and a body cap enforced while streaming.

### Changed
- Minimum Node.js is now 24.24.0 (Node security release 2026-12-07); CI
  tests Node 24 and 26.
- `NostrWSClient` is now a thin wrapper over `RelayConnection`. It keeps
  `connect` / `disconnect` / `sendMessage` / `onMessage` / `getConnectionState`
  and relay failover, and now re-sends REQ subscriptions after a reconnect.
- `nostr-crypto-utils` ^0.10.0.
- NIP-13 hashing uses `@noble/hashes` instead of Node `crypto`.
- The browser bundle exports `RelayPool`, `RelayConnection`, `NostrWSClient`
  and the NIP-01 builders and validators.

### Fixed
- Publishes still waiting for an `OK` when the socket drops are re-sent after
  the reconnect instead of timing out.
- Reconnect attempts and backoff reset only after a connection stayed open for
  `reconnect.stableMs` (`stableConnectionMs` in `NostrWSClient`, default 5000).
  Before, they reset on open or on the first frame, so a relay that accepted,
  sent a NOTICE and dropped was retried forever even with `maxAttempts` set.
- `NostrWSClient.disconnect()` during `connect()` closes the socket that is
  still opening; a late open can no longer bring the client back to connected.
- A rejecting async event listener no longer causes an unhandled rejection.
- Both servers (`NostrWSServer` and `createServer`):
  - a client that stops reading is terminated once its unsent replies pass
    `maxBufferedBytes` (default 1 MiB) instead of growing server memory;
  - each client's frames are processed in order, yielding to the event loop
    between frames, so one flooding client cannot stall the others; a backlog
    over `maxPendingPerClient` (default 1000), or more than
    `maxVerificationFailures` (default 20) bad events in 60 s, closes the
    client with 1008, and a closed client that does not finish the close
    handshake within 1 s is terminated;
  - listeners are attached before `onConnection` runs, so a protocol error
    during a slow `onConnection` no longer crashes the process; frames that
    arrive early wait for it; a rejection or throw is reported once to `onError`;
  - `onConnection`, and `onMessage` for one frame, are bounded by
    `handlerTimeoutMs` (default 30 s): the timeout is reported and the queue
    moves on;
  - a throwing `onError` is contained, and a throwing `onClose` is reported to
    `onError`.
- `NostrWSServer` accepts `port: 0`.
- `validateMessage` rejects inherited names such as `toString` and `__proto__`
  as message types, checks AUTH and COUNT shapes, requires a string
  subscription id on relay EVENT frames and string tag elements, checks event
  fields as own properties, and checks exact element counts for NOTICE, EOSE
  and CLOSE. `RelayConnection` uses it for every inbound frame.
- NIP-11: `getRelayInformation` GETs the relay URL itself with
  `Accept: application/nostr+json` and a timeout; it fetched
  `/.well-known/nostr.json` before.
- NIP-05: only plain DNS hostnames are accepted (no IP literals, numeric last
  labels, ports, paths or non-ASCII), names are limited to `[a-z0-9._-]`,
  redirects are refused, the request has a timeout, and `names` / `relays`
  are read as own properties.
- NIP-26: delegations are verified against the conditions string exactly as
  signed, so conditions in a different order no longer fail.
- NIP-44: `ENCRYPTED_DM_KIND_44` is marked deprecated (NIP-44 defines no event
  kind); docs corrected.
- `ws` peer dependency raised to ^8.23.2 (GHSA-37g9-w4hg-h9qr).

### Known issues
- Importing only the relay client from the root entry still bundles the crypto
  helpers (about 86 KB minified); import `nostr-websocket-utils/relay` instead.
- When the client closes a socket and the relay never completes the close
  handshake, reconnect waits for the browser or runtime to report the close
  (about 10 s in testing) before starting.

### Breaking
- **Server code moved to `nostr-websocket-utils/node`:** `NostrWSServer`,
  `NostrServer`, `createServer`, transports, metrics, rate limiters and the
  `ws`-typed server types (`ExtendedWebSocket`, `NostrWSServerSocket`, ...).
- **`ws` is an optional peer dependency.** Install it to use `./node`.
- **pino removed.** The default logger is silent; pass any pino-compatible
  logger as `logger`. `getLogger()` / `createLogger()` return the silent logger.
- **Reconnect is on by default** in `NostrWSClient` (`retryAttempts` defaults to
  Infinity, backoff capped at 30 s). Set `retryAttempts: 0` for the old behaviour.
  Backoff now uses full jitter.
- `NostrWSClient` options: `maxRetries` has no effect; queued messages are sent
  once on reconnect, held up to `queueSize` (default 100, oldest dropped).
- `MessageQueue` `maxSize` defaults to 100, and stale items are also removed on
  enqueue.
- `NostrWSOptions.WebSocketImpl` replaced by `socketFactory`.
- `uuid` removed (server client ids use `crypto.randomUUID()`).
- **Servers screen inbound frames before `onMessage`.** Non-JSON and malformed
  frames get a NOTICE; EVENT and AUTH events with a bad id or signature get
  `OK false`; a REQ over `maxSubscriptionsPerClient` (default 20) gets
  `CLOSED`. None of these reach `onMessage`. Set `verifyEvents: false` to skip
  signature checks.
- Sourcemaps and `examples/` are no longer in the published package.

## [0.5.0] - 2026-07-17

This is a **breaking** release that fixes the wire/crypto layer. Prior versions
did not correctly speak the NIP-01 wire protocol and shipped a broken NIP-04
implementation; message builders, validators, and several crypto primitives
changed shape. Any consumer relying on the old (non-functional) output must
update. See the migration notes below.

### Fixed — wire protocol (CRITICAL)
- **NIP-01 message builders now emit spec positional arrays.** `createReqMessage`
  → `["REQ", subId, ...filters]`, `createCloseMessage` → `["CLOSE", subId]`,
  `createNoticeMessage` → `["NOTICE", msg]`, `createOkMessage` →
  `["OK", eventId, bool, msg]`. Previously they emitted `["REQ", {subscription_id,
  filters}]` etc., which every compliant relay rejects. Downstream emitters fixed
  too: NIP-46 transport `subscribe`, NIP-28 channel subscribe/unsubscribe, NIP-33
  parameterized subscribe, and NIP-02 `createContactListSubscription` (which
  previously omitted the subscription id entirely).
- **`validateMessage` / `validateEvent` rewritten for positional args.** Control
  messages with string/boolean payloads (`NOTICE`/`EOSE`/`OK`/`CLOSED`) are now
  accepted; `CLOSED` added to `MESSAGE_TYPES`.
- **MessageQueue no longer corrupts tuples.** It now stores and sends the original
  wire tuple verbatim instead of destructuring `[type, ...data]` and rebuilding
  `[type, data]` (which turned `["REQ","sub1",{...}]` into `["REQ",["sub1",{...}]]`).

### Fixed — crypto (CRITICAL / HIGH)
- **NIP-04 key arguments were swapped.** `encryptMessage`/`decryptMessage` are now
  called as `(message, senderPriv, recipientPub)` and `(ciphertext, recipientPriv,
  senderPub)` per the nostr-crypto-utils signature. Every kind-4 DM was previously
  broken and non-interoperable. `createEncryptedDM` now also includes `pubkey` and
  `created_at` so the event is publishable.
- **`validateSignature` performed no verification** (returned `true` for any event
  with a string `sig`, and `true` for non-EVENT messages). It now performs real
  BIP-340 verification (`validateEvent` + `verifySignature`), is `async`
  (returns `Promise<boolean>`), and returns `false` for non-EVENT messages.
- **NIP-26 delegation rewritten per spec.** A token is now
  `schnorr(sha256("nostr:delegation:<delegatee>:<conditions>"))`, not an event
  signature; verification no longer re-serializes with a fresh `created_at`.
  Conditions use the NIP-26 grammar (`kind=`, `created_at>`, `created_at<`).
- **NIP-13 proof of work rewritten per spec.** The nonce is committed in a
  `["nonce", n, target]` tag inside the standard 6-element NIP-01 id preimage;
  `calculatePowEventId` now returns `{ id, nonce, tags }`; `validateEventPoW`
  recomputes the id before counting leading zero bits (a forged `id` of `"0000…"`
  is rejected).

### Fixed — validation / encoding (HIGH / MEDIUM)
- `validateEvent` uses strict type checks (accepts kind:0, empty content,
  `created_at:0`) and enforces hex format on `id`/`pubkey`/`sig`.
- `bech32Decode` normalizes all-uppercase input (BIP-173 / QR) and lifts the
  90-char cap for NIP-19 TLV entities; `encodeToBech32` throws on odd-length /
  non-hex input instead of minting a checksum-valid string for the wrong key.
- NIP-19 `encode*/decode*` enforce 32-byte (64 hex char) lengths.
- NIP-16 `getEventTreatment` no longer classifies kind 41/42 (channel
  metadata/message) as replaceable — prevents channel-history data loss.
- NIP-05 percent-encodes the local-part before building the well-known query.
- `NostrWSFilter` tag queries use NIP-01 `#e`/`#p` keys instead of
  `tags: Record<string,string[]>`.

### Added
- Real unit tests for the wire/crypto surface (previously zero): NIP-01 wire
  round-trips, NIP-04 encrypt→decrypt round-trip + argument-order guards,
  forged-signature rejection, NIP-26 create→verify round-trip, NIP-13 mined-id
  vs recomputed-id, bech32/NIP-19 known-answer vectors, and MessageQueue
  tuple-preservation. Uses the shared `nostr-vectors.json` known-answer vectors.
- `@noble/curves` and `@noble/hashes` as direct dependencies (NIP-26 schnorr).

## [0.4.0] - 2026-03-06

### Changed
- **Pino 10:** Upgraded logger from pino ^8.x to ^10.3.1
- **UUID 13:** Upgraded from uuid ^9.x to ^13.0.0
- **Vitest 4:** Upgraded test framework
- **esbuild:** Replaced webpack with esbuild for browser bundling
- **nostr-crypto-utils** dependency upgraded to ^0.6.0
- Dropped Node.js 16 support, CI runs on Node 20.x + 22.x

### Added
- NIP-44 encryption and NIP-46 transport via nostr-crypto-utils v0.5.1
- CommonJS `package.json` in dist/cjs for Node-RED compatibility

### Fixed
- WSS enforcement, payload size limits, backoff jitter, rate limiter cleanup
- Resolved npm audit vulnerabilities
- Fixed broken typedoc links in README

## [0.3.14] - 2025-02-19

### Changed
- Updated dependencies and fixed broken validateResponse import
- Fixed import from nostr-crypto-utils

## [0.3.13] - 2025-01-13

### Added
- Browser support via webpack bundle
- New browser entry point for direct browser usage
- Example HTML file demonstrating browser usage
- Source maps for better debugging
- UMD bundle for CDN usage

### Changed
- Updated package.json to include browser field
- Enhanced build process to support browser environments

## [0.3.11] - 2025-01-05

### Added
- CommonJS support and included dist/ in package

## [0.3.10] - 2025-01-02

### Changed
- Updated nostr-crypto-utils dependency to ^0.4.10 for better ESM compatibility
- Updated to use npm-published nostr-crypto-utils package

## [0.3.9] - 2025-01-02

### Fixed
- Enhanced Node.js compatibility with proper CJS/ESM module support
- Improved module resolution for both CommonJS and ES Module environments
- Fixed package exports to ensure consistent behavior across different Node.js versions

## [0.3.1] - 2024-12-30

### Changed
- Switched testing framework from Jest to Vitest
- Removed nostr-tools dependency
- Updated pino logger to version 8.17.2
- Fixed TypeScript type issues and linting errors
- Improved type safety across the codebase

### Removed
- Removed nostr-tools peer dependency
- Removed Jest-related dependencies

## [0.3.0] - 2024-12-30

### Added
- Comprehensive TypeScript type definitions
- Enhanced WebSocket connection management
- Improved message queue implementation
- Better error handling and logging

### Changed
- Updated to nostr-crypto-utils 0.4.2
- Refactored core functionality for better type safety
- Enhanced documentation
