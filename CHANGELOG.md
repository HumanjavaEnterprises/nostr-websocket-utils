# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.6.0] - unreleased

Fixes from the 2026-11-10 review of the published 0.5.0 tarball. Minor bump
(0.x) because of the breaking changes listed first.

### Breaking
- **Node.js 22.12 or newer is required** (`engines`). Node 20 is past end of life. CI now runs on Node 22, 24 and 26.
- **`onMessage` receives the parsed, validated frame** (e.g. `['EVENT', subId, event]`)
  instead of the raw JSON string. Frames that fail validation never reach it;
  they go to the new `onInvalidMessage(raw, reason)`. Migration: drop your
  `JSON.parse(msg)`.
- **Inbound `EVENT`s are signature-verified by default.** Events whose id or
  BIP-340 signature does not verify are dropped. Opt out with `verifyEvents: false`.
- **Frames for subscriptions the client never opened are dropped.** The client
  tracks `REQ` / `COUNT` ids sent through `sendMessage` (`CLOSE` and relay
  `CLOSED` untrack); `EVENT` / `EOSE` / `CLOSED` / `COUNT` for other ids go to
  `onInvalidMessage`. Opt out with `allowUnknownSubscriptions: true`.
- **Inbound limits:** frames over `maxMessageBytes` (default 512 KiB) are dropped;
  at most `maxPendingVerifications` (default 1000) frames wait for verification,
  overflow is dropped and reported to `onError` once per burst. With `ws`, frames
  over 4x `maxMessageBytes` close the connection.
- **Server helpers screen client frames** (`createServer` and `NostrWSServer`):
  malformed or non-client frames get a `NOTICE`, EVENT / AUTH events that fail
  id/signature verification get `OK false`, and a REQ beyond
  `maxSubscriptionsPerClient` (default 20) gets `CLOSED`; none of these reach
  `onMessage`. Frames from one client are processed in order, yielding to the
  event loop between frames. Opt out of signature checks with `verifyEvents: false`.
- **Server per-client limits** close or drop abusive clients: unsent replies over
  `maxBufferedBytes` (1 MiB) terminate the socket; `maxVerificationFailures`
  (20 per 60 s) and a backlog over `maxPendingPerClient` (1000) close it with
  1008; an `onMessage` slower than `handlerTimeoutMs` (30 s) is reported to
  `onError` and skipped. `createServer` now attaches its listeners before
  awaiting `onConnection` (early frames wait for it; a protocol error during
  it no longer crashes the process), and a rejecting `onConnection` goes to
  `onError` in both servers. `NostrWSServer` accepts `port: 0`.
- **Tracked subscription ids** are dropped on an unexpected disconnect unless
  their REQ is still queued, and are tracked before the send is queued (a
  racing `disconnect()` clears them).
- **Send queue is bounded by default:** `queueSize` 1000 and `maxRetries` 3
  (both were unbounded). The queue is cleared when the client reaches `FAILED`
  or `disconnect()` is called; each dropped message is reported to `onError`.
  The send-retry delay is now its own option, `queueRetryDelay` (it used to
  share `retryDelay` with reconnect backoff).
- **`validateMessage` is stricter:** unknown types (incl. `toString`,
  `__proto__`, internal `PING`/`PONG`/`error`) are rejected; `AUTH` and `COUNT`
  are shape-checked; relay `EVENT` frames need a string subscription id; every
  tag element must be a string; exact element counts for NOTICE/EOSE/CLOSE.
  Event field checks use own properties.
- **Browser build:** `dist/browser/nostr-websocket-utils.min.js` is now an ESM
  module (it was an IIFE exposing `window.NostrWebSocketUtils`, which never
  worked: it bundled `ws` and read `process`). Load it with `<script type="module">`.
- **Logging:** `pino` is no longer a dependency and `LOG_LEVEL` is no longer read.
  The default logger is a console logger at level `warn`; pass `logger` to change
  it. The exported `Logger` type is now a small structural interface (pino
  loggers still satisfy it).
- **`engines.node` is `>=20.19`** (`@noble/*` 2.x is ESM-only; the CJS build
  needs `require(esm)`).
- Reconnect backoff: the first reconnect now waits `retryDelay` (was 2x), and the
  reconnect budget and backoff only reset after a connection stays up
  `stableConnectionMs` (default 5000); valid frames do not count.
- The duplicate `ConnectionState` enum in `types/index` is gone; the one from
  `types/messages` is exported everywhere (same values).
- Server: `handlerTimeoutMs` now also bounds `onConnection`. If it has not
  settled in time, `onError` gets `onConnection timed out after N ms` and the
  client's queued frames are processed anyway.

### Fixed
- **Browser entry works** (W1): new platform-neutral client using `globalThis.WebSocket`
  (or `options.WebSocket`); no `ws`, no hard dependency on `process` (one guarded
  `globalThis.process?.env` read inside nostr-crypto-utils' logger), no Node built-ins in the browser
  graph. `exports["."]` now lists the `browser` condition first, pointing at ESM
  `dist/browser.js`; new `./browser` subpath.
- **`disconnect()` stays disconnected** (W2): it cancels pending reconnects and
  detaches the socket before closing it, so its `close` event no longer schedules
  a reconnect.
- **Queue no longer spins** (W3): it pauses while not connected, schedules a single
  retry timer after a failure, and `staleTimeout` is now passed through.
- **Inbound frames validated** (W4): new `parseRelayMessage` / `validateRelayMessage`
  check EVENT/OK/EOSE/CLOSED/NOTICE/AUTH/COUNT shapes; payloads are no longer
  logged; `createServer` no longer logs every inbound message at info level.
- **NIP-11** (W6): `getRelayInformation` now GETs the relay's own http(s) URL with
  `Accept: application/nostr+json` and a timeout (it fetched the NIP-05 file).
- **README and examples** (W7) rewritten against the real API; every code block
  was run against a local relay stub. `new NostrWSClient(url)` accepts a single
  string (it iterated the string's characters). Removed the client
  "heartbeat" claim.
- **Accept-then-drop relays** no longer get reconnected forever (the attempt
  counter used to reset on every `open`).
- **User callbacks** (`onMessage`, `onInvalidMessage`, `onStateChange`) may be
  async; throws and rejections go to `onError`, and a throwing `onError` is only
  logged (no unhandled rejections or uncaught exceptions).
- **`disconnect()` while connecting** closes the in-flight socket at once (it
  used to linger until `connectionTimeout`), and `connect(); disconnect();
  connect()` now ends connected.
- **HTTP body cap streams** (NIP-11 and NIP-05): the body is read chunk by chunk
  and cancelled as soon as it passes the cap (a chunked body with no
  content-length used to be buffered whole); the timeout covers the body.
- **NIP-05** also rejects hosts the URL parser reads as an IPv4 number (e.g.
  `0x7f.1`), a numeric last label, and non-ASCII identifiers, and requires the
  parsed URL host to equal the validated domain.
- **Connection timeout** (W8): a socket that times out is closed and its late
  events are ignored, so it can no longer flip the client to `CONNECTED`; a
  socket's `close` only drives reconnection after it opened, and there is a
  single reconnect timer.
- **Packaging** (W9, W10): dropped `uuid`/`@types/uuid` (uses `crypto.randomUUID`),
  `pino`; no source maps, test mocks, `report.html` or examples in the tarball;
  `dist/` is cleaned before each build; `sideEffects: false`.
- **NIP-26** (W11): delegated events are verified against the tag's original
  conditions string, so validly signed tokens with reordered conditions pass.
  `verifyDelegation` also accepts the conditions string.
- **NIP-05** (W11): `verifyNIP05Identifier` requires a plain DNS hostname (no path,
  query, port, credentials or IP literal), refuses redirects, has a timeout and a
  body-size cap.
- `ENCRYPTED_DM_KIND_44` is marked deprecated: kind 44 is not a DM kind (NIP-17
  uses kind 14 inside a gift wrap).

### Added
- `verifyEvent` (async; shape check + nostr-crypto-utils `verifySignature`),
  `parseRelayMessage` / `validateRelayMessage` (shape-only),
  `validateEventShape` (`validateEvent` is now a deprecated alias),
  `relayInfoUrl`, `createLogger`, `getQueueSize()`, `getSubscriptions()`,
  options `onStateChange`, `onInvalidMessage`, `WebSocket`, `maxMessageBytes`,
  `maxPendingVerifications`, `allowUnknownSubscriptions`, `stableConnectionMs`;
  server options `verifyEvents`, `maxSubscriptionsPerClient`.
- Requires `ws` `^8.23.0` (was `^8.21.1`; versions up to 8.22.2 have a
  memory-exhaustion advisory, GHSA-37g9-w4hg-h9qr).
- Depends on `nostr-crypto-utils` `^0.10.0` (silent, strict `verifySignature`; no
  module-load side effects, so it is also used by the browser entry).
- Dev: vitest / @vitest/coverage-v8 ^4.1.12, `overrides.minimatch` ^11.0.1;
  plain `npm audit` is clean.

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
