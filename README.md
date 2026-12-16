**nostr-websocket-utils v0.6.0**

***

# nostr-websocket-utils

[![npm version](https://img.shields.io/npm/v/nostr-websocket-utils.svg)](https://www.npmjs.com/package/nostr-websocket-utils)
[![License](https://img.shields.io/npm/l/nostr-websocket-utils.svg)](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/LICENSE)
[![Build Status](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/workflows/CI/badge.svg)](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/actions)
[![Documentation](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/workflows/Documentation/badge.svg)](https://humanjavaenterprises.github.io/nostr-websocket-utils/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue.svg)](https://www.typescriptlang.org)
[![code style: prettier](https://img.shields.io/badge/code_style-prettier-ff69b4.svg)](https://github.com/prettier/prettier)

A TypeScript library for building Nostr protocol WebSocket clients and servers.

It runs the same way in browsers, phone webviews and React Native, web workers
and Node 24.24+: the client uses the platform `WebSocket` and has no Node
dependencies. A relay server lives in the separate `nostr-websocket-utils/node`
entry point.

## Features

- Relay client built on the platform `WebSocket` (or any socket you inject)
- Subscriptions restored automatically after every reconnect
- Reconnect with exponential backoff and full jitter
- Stall watchdog: reconnects when a relay goes silent while you are subscribed
- `pause()` / `resume()` for apps moving to the background and back
- Per-relay connection state events, so an app can show live status
- `publish()` returns the relay's `OK` result (accepted or rejected, with reason)
- `EOSE`, `CLOSED`, `NOTICE` and NIP-42 `AUTH` challenges handled
- Bounded send queues; nothing grows without limit while offline
- Pluggable logger (pino-compatible), silent by default
- NIP-01 wire builders and validators, NIP-04/44/46 helpers via nostr-crypto-utils

## NIPs Support Status

🟢 Fully implemented 🟡 Partially implemented 🔴 Not implemented

| NIP | Status | Description |
|-----|--------|-------------|
| 01 | 🟢 | Basic protocol flow & WebSocket connections |
| 02 | 🟢 | Contact List and Petnames |
| 04 | 🟢 | Encrypted Direct Messages |
| 11 | 🟢 | Relay Information Document |
| 13 | 🟢 | Proof of Work |
| 15 | 🟢 | End of Stored Events Notice |
| 16 | 🟢 | Event Treatment |
| 19 | 🟢 | bech32-encoded entities |
| 20 | 🟢 | Command Results |
| 26 | 🟢 | Delegated Event Signing |
| 42 | 🟢 | Authentication of clients to relays |
| 44 | 🟢 | Versioned Encrypted Payloads |
| 46 | 🟢 | Nostr Connect / Remote Signing transport |

> **⚠️ 0.5.0 is a breaking release.** It fixes the wire/crypto layer — message
> builders now emit spec-compliant NIP-01 positional arrays (earlier versions
> emitted an object shape that every compliant relay rejects) and the NIP-04
> DM implementation had its key arguments swapped. Any consumer relying on the
> old (non-functional) output must update. See [CHANGELOG.md](_media/CHANGELOG.md).

### Wire format (NIP-01)

All builders emit spec-shaped positional arrays exactly as they appear on the wire:

```typescript
import { createReqMessage, createCloseMessage, createNoticeMessage } from 'nostr-websocket-utils';
import { createOkMessage } from 'nostr-websocket-utils';

createReqMessage('sub1', [{ kinds: [1] }]); // ["REQ","sub1",{"kinds":[1]}]
createCloseMessage('sub1');                 // ["CLOSE","sub1"]
createNoticeMessage('hello');               // ["NOTICE","hello"]
createOkMessage('<eventId>', true, 'ok');   // ["OK","<eventId>",true,"ok"]
```

Tag filters use NIP-01 `#e` / `#p` keys (e.g. `{ kinds: [4], '#p': [pubkey] }`).

### WebSocket Protocol Implementation Details

This package implements the Nostr WebSocket protocol with full support for the core NIPs that define WebSocket behavior. Here's how it works:

#### Key Features & Compliance

1. **Protocol Implementation**:
   - Full implementation of Nostr WebSocket protocol
   - Support for all standard message types (EVENT, REQ, CLOSE, etc.)
   - Robust error handling and status reporting

2. **Connection Management**:
   - Automatic reconnection with configurable backoff
   - Heartbeat mechanism for connection health
   - Connection pooling and load balancing

3. **Message Handling**:
   - Type-safe message processing
   - Support for subscription management
   - Efficient event filtering

4. **Security & Best Practices**:
   - Secure WebSocket connections (WSS)
   - Implementation of authentication protocols
   - Rate limiting and protection mechanisms

#### Interoperability

This implementation ensures compatibility with:
- All major Nostr relays
- Other Nostr clients and libraries
- Standard WebSocket tooling and infrastructure

#### Validation & Testing

The package includes:
- Comprehensive test suites for protocol compliance
- Connection reliability testing
- Performance benchmarks for message handling

## Installation

```bash
npm install nostr-websocket-utils
```

Requires Node 24.24+ when used in Node. For the server entry point also install
the optional peer dependency: `npm install ws`.

## Quick start: browser, phone or Node

```typescript
import { RelayPool } from 'nostr-websocket-utils';

const pool = new RelayPool(['wss://relay.one.example', 'wss://relay.two.example']);

// Live status per relay: idle | connecting | open | reconnecting | paused | failed | closed
pool.on('state', (url, state) => console.log(url, state));
pool.on('notice', (url, message) => console.log('notice from', url, message));

// Subscribe. Events are de-duplicated across relays, and the subscription
// is re-sent automatically after any reconnect.
const sub = pool.subscribe([{ kinds: [1], limit: 20 }], {
  onEvent: (event, relay) => console.log(relay, event.content),
  onEose: () => console.log('caught up'),
  onClosed: (reason, relay) => console.log(relay, 'closed the subscription:', reason)
});

// Publish a signed event and see what each relay said.
const results = await pool.publish(signedEvent);
// [{ relay: 'wss://relay.one.example', accepted: true, message: '' }, ...]

sub.close();
```

### Background and foreground

Phones suspend sockets in the background. Pause on hide and resume on show;
subscriptions and queued messages are kept and restored.

```typescript
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pool.pause();
  else pool.resume();
});
```

### One relay

`RelayConnection` is the single-relay building block behind `RelayPool`:

```typescript
import { RelayConnection } from 'nostr-websocket-utils';

const relay = new RelayConnection('wss://relay.example', {
  reconnect: { initialMs: 500, maxMs: 30_000 }, // or false
  stallTimeoutMs: 60_000, // 0 disables the watchdog
  publishTimeoutMs: 10_000,
  maxQueue: 100
});
relay.on('auth', (challenge) => {
  // NIP-42: sign a kind 22242 event, then
  // relay.sendRaw(['AUTH', signedAuthEvent]);
});
await relay.connect();
const { accepted, message } = await relay.publish(signedEvent);
```

### Custom sockets and logging

```typescript
import { RelayPool, consoleLogger } from 'nostr-websocket-utils';

const pool = new RelayPool(urls, {
  socketFactory: (url) => new MyWebSocket(url), // anything WHATWG WebSocket-shaped
  logger: consoleLogger('debug')                 // or a pino logger
});
```

### Via CDN

```html
<script src="https://unpkg.com/nostr-websocket-utils/dist/browser/nostr-websocket-utils.min.js"></script>
<script>
  const pool = new NostrWebSocketUtils.RelayPool(['wss://relay.example']);
  pool.subscribe([{ kinds: [1], limit: 5 }], { onEvent: (e) => console.log(e.content) });
</script>
```

The browser bundle contains the relay client and the NIP-01 helpers. Import the
ESM build for crypto helpers.

`nostr-websocket-utils/browser` also works as an import in a bundled app
(ESM and CommonJS); the script above is its fallback for plain script tags.
For the smallest bundle, import the relay client on its own:
`import { RelayPool } from 'nostr-websocket-utils/relay'` (about 12 KB
minified, no crypto helpers). The root entry has no `ws`, `pino` or `node:`
imports, but it also bundles the crypto helpers (about 86 KB minified).

### NostrWSClient (compatibility)

`NostrWSClient` keeps the 0.5.x shape (raw messages, failover across a list of
relays) on top of the new client. REQ subscriptions sent through it are
re-sent after a reconnect.

```typescript
import { NostrWSClient } from 'nostr-websocket-utils';

const client = new NostrWSClient(['wss://relay.example'], {
  onMessage: (raw) => console.log(raw),
  onStateChange: (state) => console.log(state)
});
await client.connect();
await client.sendMessage(['REQ', 'sub1', { kinds: [1] }]);
```

## Server (Node)

```typescript
import { createServer } from 'nostr-websocket-utils/node';

const server = createServer({
  port: 8080,
  onMessage: async (message, socket) => {
    // Only shape-checked frames arrive here; EVENT and AUTH signatures are verified.
    console.log('Received message:', message);
  },
  onError: (error) => console.error(error)
});
```

Every client is screened before `onMessage`. Malformed frames get a NOTICE,
events with a bad id or signature get `OK false`, and a REQ over the
subscription cap gets `CLOSED`. Each client's frames are processed in order
with a bounded backlog, so one client cannot stall the others.

| Option | Default | Effect |
|---|---|---|
| `verifyEvents` | `true` | Verify id and signature of inbound EVENT and AUTH events |
| `maxSubscriptionsPerClient` | 20 | Open subscriptions per client |
| `maxBufferedBytes` | 1 MiB | Terminate a client whose unsent replies pass this (it stopped reading) |
| `maxVerificationFailures` | 20 | Bad events per 60 s before the client is closed with 1008 |
| `maxPendingPerClient` | 1000 | Frames waiting per client before it is closed with 1008 |
| `handlerTimeoutMs` | 30000 | Longest `onConnection`, or `onMessage` for one frame, before it is reported and skipped |

## Dependencies

- nostr-crypto-utils (^0.10.0) for cryptographic operations
- @noble/curves + @noble/hashes (^2.2.0) for NIP-13 hashing and NIP-26 delegation
- ws (^8.23.2, optional peer dependency) for the server in `nostr-websocket-utils/node`

## Documentation

API documentation: [documentation site](https://humanjavaenterprises.github.io/nostr-websocket-utils/).
See [CHANGELOG.md](_media/CHANGELOG.md) for the 0.6.0 migration notes.

## Security

### Dependency Vulnerability Status

We actively monitor and address security vulnerabilities in this codebase. **`npm audit --omit=dev` reports zero vulnerabilities** for this package: there are no known security issues in production dependencies.

Any remaining `npm audit` findings are moderate-severity advisories in development-only tooling (vitest, typedoc and their transitive dependencies) whose fixes require breaking major upgrades. CI fails on any advisory in shipped dependencies and on any high or critical advisory in dev dependencies. These are devDependencies that are never included in the published package and pose no risk to consumers of this library. We monitor upstream fixes and update promptly when they become available.

## Contributing

Contributions are welcome! Please read our [Contributing Guide](_media/CONTRIBUTING.md) for details on our code of conduct and the process for submitting pull requests.

## License

This project is licensed under the MIT License - see the [LICENSE](_media/LICENSE) file for details.

## Related Projects

- [nostr-protocol](https://github.com/nostr-protocol/nostr)

## Getting help

If you have any questions or need help, please:

1. Check the [documentation](https://humanjavaenterprises.github.io/nostr-websocket-utils/)
2. Open an [issue](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/issues)

---

## Support

☕ If this project saved you time or taught you something, you can [buy me a coffee](https://buymeacoffee.com/vveerrgg). Built and shared freely by [@vveerrgg](https://github.com/vveerrgg).
