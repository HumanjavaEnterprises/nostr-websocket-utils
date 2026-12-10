# nostr-websocket-utils

[![npm version](https://img.shields.io/npm/v/nostr-websocket-utils.svg)](https://www.npmjs.com/package/nostr-websocket-utils)
[![License](https://img.shields.io/npm/l/nostr-websocket-utils.svg)](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/LICENSE)
[![Build Status](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/workflows/CI/badge.svg)](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/actions)

WebSocket client and server utilities for Nostr relays, in TypeScript.

- **Client:** connects to one relay, or fails over across a list. Reconnects are bounded, and so is the outbound queue. A call to `disconnect()` always stays disconnected.
- **Inbound safety:** every relay frame is size-checked, parsed once, and checked against its exact NIP shape: `EVENT`, `OK`, `EOSE`, `CLOSED`, `NOTICE`, `AUTH`, `COUNT`. By default, each `EVENT` also gets its id and signature verified, and frames for subscriptions this client never opened are dropped, all before your callback sees it.
- **Browser build:** an ESM browser entry that uses the platform `WebSocket`. It never pulls in `ws` or Node built-ins and has no hard dependency on `process` (the only reference is a guarded `globalThis.process?.env` log-level read inside nostr-crypto-utils).
- **Server:** a small `ws`-based server (`createServer`) for tests, bridges and relays you write yourself. It drops malformed frames, verifies event signatures and caps subscriptions per client before your handler runs.
- **NIP helpers:** NIP-01 wire builders, NIP-11 relay info, NIP-04/44 payloads, NIP-19, NIP-26, NIP-13 and more.

ESM and CommonJS. Requires Node.js **20.19 or newer** (or any browser with `WebSocket`).

## Installation

```bash
npm install nostr-websocket-utils
```

## Client

```js
import { NostrWSClient, createReqMessage, createCloseMessage } from 'nostr-websocket-utils';

const client = new NostrWSClient('wss://relay.example.com', {
  retryAttempts: 3, // reconnect up to 3 times after a drop (default 0)
  onMessage: (msg) => {
    // msg is already parsed and validated, e.g. ['EVENT', subId, event]
    if (msg[0] === 'EVENT') console.log('event', msg[2].id, msg[2].content);
    if (msg[0] === 'EOSE') console.log('end of stored events for', msg[1]);
  },
  onError: (err) => console.error('relay error:', err.message),
});

await client.connect();
await client.sendMessage(createReqMessage('notes', [{ kinds: [1], limit: 5 }]));

// ... later
await client.sendMessage(createCloseMessage('notes'));
await client.disconnect();
```

Pass an array to fail over across relays: `new NostrWSClient(['wss://a.example', 'wss://b.example'])`.

### Options

| Option | Default | Meaning |
|---|---|---|
| `onMessage(msg)` | none | Receives each validated relay frame, already parsed. May be async; a throw or rejection goes to `onError` |
| `onInvalidMessage(raw, reason)` | none | Receives each frame that failed validation; it is never passed to `onMessage` |
| `verifyEvents` | `true` | Verify the id and BIP-340 signature of every inbound `EVENT` |
| `allowUnknownSubscriptions` | `false` | Deliver `EVENT`/`EOSE`/`CLOSED`/`COUNT` frames for ids this client never opened with `sendMessage(['REQ', id, ...])` (or `['COUNT', id, ...]`) |
| `maxMessageBytes` | `524288` | Largest inbound frame, in bytes; larger frames go to `onInvalidMessage`. With `ws`, frames over 4x this close the connection |
| `maxPendingVerifications` | `1000` | Inbound frames waiting for verification and delivery; overflow is dropped and reported to `onError` once per burst |
| `onStateChange(state)` | none | Called on every `ConnectionState` change |
| `onError(err)` | none | Socket errors, dropped queued messages, callback errors. A throwing `onError` is only logged |
| `connectionTimeout` | `5000` | Time limit for each connection attempt, in ms. A socket that times out is closed and ignored |
| `retryAttempts` | `0` | Number of reconnect attempts after a drop or a failed `connect()` |
| `retryDelay` | `1000` | First reconnect delay, in ms; it doubles on each further attempt (capped at 30 s) |
| `stableConnectionMs` | `5000` | The reconnect budget and backoff are restored only after a connection stays open this long (valid frames do not count) |
| `queueSize` | `1000` | Maximum number of queued outbound messages. `sendMessage` throws when the queue is full |
| `maxRetries` | `3` | Send retries per queued message |
| `queueRetryDelay` | `1000` | Delay between send retries, in ms |
| `staleTimeout` | none | Drop queued messages older than this, in ms |
| `logger` | console at `warn` | Any object with `debug/info/warn/error` methods, such as pino or `console` |
| `WebSocket` | `ws` (Node), `globalThis.WebSocket` (browser) | WebSocket implementation |

### Connection behaviour

- `sendMessage` works while the client is `CONNECTING` or `RECONNECTING`; the message waits in the queue and goes out once the socket opens. It throws when the client is `DISCONNECTED` or `FAILED`.
- A relay that accepts and then drops connections uses up the reconnect budget: attempts and backoff only reset once a connection has stayed open for `stableConnectionMs`, even if the relay sends valid frames before dropping.
- When the reconnect attempts run out, the client moves to `FAILED`. The queue is cleared, and `onError` receives each dropped message. Call `connect()` to start again.
- `disconnect()` aborts a connection attempt in flight, cancels any pending reconnect, drops the queue and tracked subscriptions, and leaves the client `DISCONNECTED`.
- `REQ` ids sent through `sendMessage` are tracked (`getSubscriptions()`); `CLOSE`, or a relay `CLOSED`, untracks them.
- The client sends no pings of its own. If you need to detect half-open connections, send a cheap `REQ` periodically and watch for `EOSE`.

### Validating frames yourself

```js
import { parseRelayMessage, verifyEvent } from 'nostr-websocket-utils';

const result = parseRelayMessage('["NOTICE","hello"]');
console.log(result.ok, result.ok && result.message); // true [ 'NOTICE', 'hello' ]

console.log(parseRelayMessage('["EVENT","s",{"bogus":1}]')); // { ok: false, reason: 'EVENT payload: ...' }
console.log(await verifyEvent({ id: 'nope' })); // false
```

`parseRelayMessage`, `validateMessage(msg)` and `validateEventShape(event)` check shape only. `verifyEvent(event)` (async) checks shape, id and signature.

## Browser

Bundlers (Vite, esbuild, webpack, Rollup) pick the ESM browser entry automatically through the `browser` export condition. You can also import it explicitly:

```js
import { NostrWSClient, createReqMessage } from 'nostr-websocket-utils/browser';
```

The browser entry exports the client, frame validation, `verifyEvent`, the NIP-01 builders, NIP-11 and the logger helpers. The Node-only server and NIP helpers stay in the main entry.

Without a bundler, use the self-contained ESM bundle:

```html
<script type="module">
  import { NostrWSClient } from 'https://cdn.jsdelivr.net/npm/nostr-websocket-utils@0.6.0/dist/browser/nostr-websocket-utils.min.js';

  const client = new NostrWSClient('wss://relay.example.com', {
    onMessage: (msg) => console.log(msg),
  });
  await client.connect();
</script>
```

See `examples/browser.html` in the repository.

## Server

```js
import { createServer } from 'nostr-websocket-utils';

const server = createServer({
  port: 8080,
  host: '127.0.0.1',
  maxSubscriptionsPerClient: 20, // default; a REQ over the cap is answered with CLOSED
  onMessage: (msg, socket) => {
    // msg is a shape-checked client frame (EVENT / REQ / CLOSE / AUTH / COUNT);
    // EVENT and AUTH events have a verified id and signature
    if (msg[0] === 'REQ') socket.send(JSON.stringify(['EOSE', msg[1]]));
  },
});

// ... later
server.stop();
```

Each client's frames are handled one at a time, in order, yielding to the event loop between frames so one busy client cannot starve the others. Frames that arrive while an async `onConnection` is still running wait for it. Malformed frames get a `NOTICE`, and events that fail verification get `OK false`; neither reaches `onMessage`. Set `verifyEvents: false` to skip signature checks.

Per-client limits (all options of `createServer` and `NostrWSServer`):

| Option | Default | Meaning |
|---|---|---|
| `maxSubscriptionsPerClient` | `20` | A REQ over the cap is answered with `CLOSED` |
| `maxBufferedBytes` | `1048576` | A client whose unsent replies exceed this (it stopped reading) is terminated |
| `maxVerificationFailures` | `20` | Failed EVENT/AUTH verifications within 60 s before the client is closed with 1008 |
| `maxPendingPerClient` | `1000` | Frames waiting to be processed; overflow closes the client with 1008 |
| `handlerTimeoutMs` | `30000` | A slower `onMessage` (or `onConnection`) is reported to `onError` and the client's queue moves on |

`maxBufferedBytes` is checked when the library sends its own replies (`NOTICE`, `OK`, `CLOSED`). Data your handler sends with `socket.send` is yours to bound. Raising `maxPendingPerClient` raises the worst-case memory one client can use along with it.

For `AUTH`, the server only checks the shape (kind 22242) and the signature. Checking the challenge, the relay tag and `created_at` (NIP-42) is up to you:

```js
import { createServer } from 'nostr-websocket-utils';
import { randomUUID } from 'node:crypto';

const RELAY_URL = 'wss://relay.example.com';
const challenges = new WeakMap();

const server = createServer({
  port: 8080,
  onConnection: async (socket) => {
    const challenge = randomUUID();
    challenges.set(socket, challenge);
    socket.send(JSON.stringify(['AUTH', challenge]));
  },
  onMessage: (msg, socket) => {
    if (msg[0] !== 'AUTH') return;
    const event = msg[1]; // signature already verified
    const tag = (name) => event.tags.find((t) => t[0] === name)?.[1];
    const fresh = Math.abs(Date.now() / 1000 - event.created_at) < 600;
    const ok = tag('challenge') === challenges.get(socket) && tag('relay') === RELAY_URL && fresh;
    socket.send(JSON.stringify(['OK', event.id, ok, ok ? '' : 'auth-required: bad challenge']));
  },
});

// ... later
server.stop();
```

`NostrWSServer` is also exported, with the same screening. It adds `maxConnections`, a ping/pong liveness check for clients (`pingInterval`), and `rateLimits`.

## NIP-11 relay information

```js
import { getRelayInformation } from 'nostr-websocket-utils';

const info = await getRelayInformation('wss://relay.example.com', { timeoutMs: 5000 });
console.log(info.name, info.supported_nips);
```

The function sends a `GET` to the relay URL itself (`wss` becomes `https`, `ws` becomes `http`) with `Accept: application/nostr+json`. The body is capped at 1 MiB while streaming, and the timeout covers the body. Redirects are followed, as NIP-11 allows; keep that in mind when calling it server-side.

## Wire format (NIP-01)

All builders emit positional arrays exactly as they appear on the wire:

```js
import { createReqMessage, createCloseMessage, createNoticeMessage, createOkMessage } from 'nostr-websocket-utils';

console.log(createReqMessage('sub1', [{ kinds: [1] }])); // [ 'REQ', 'sub1', { kinds: [ 1 ] } ]
console.log(createCloseMessage('sub1'));                 // [ 'CLOSE', 'sub1' ]
console.log(createNoticeMessage('hello'));               // [ 'NOTICE', 'hello' ]
console.log(createOkMessage('0'.repeat(64), true, ''));  // [ 'OK', '000…', true, '' ]
```

Tag filters use NIP-01 `#e` / `#p` keys (e.g. `{ kinds: [1], '#p': [pubkey] }`).

## NIPs

🟢 implemented · 🟡 partial

| NIP | Status | Notes |
|-----|--------|-------|
| 01 | 🟢 | Wire builders, strict frame validation, event id + signature verification |
| 02 | 🟢 | Contact lists |
| 04 | 🟢 | Encrypted DMs (legacy; prefer NIP-17 in nostr-crypto-utils) |
| 05 | 🟢 | `verifyNIP05Identifier`: plain hostnames only, redirects refused, timeout |
| 11 | 🟢 | `getRelayInformation` |
| 13 | 🟢 | Proof of work |
| 15 | 🟢 | EOSE |
| 19 | 🟢 | bech32 entities |
| 20 | 🟢 | OK command results |
| 26 | 🟡 | Delegation tokens (NIP-26 is marked unrecommended upstream) |
| 42 | 🟡 | `AUTH` challenges are validated and delivered to `onMessage`; signing the reply is up to you |
| 44 | 🟢 | Versioned encrypted payloads |
| 45 | 🟡 | `COUNT` frames are validated and delivered |
| 46 | 🟢 | Nostr Connect transport |

## Logging

The library logs through a small console logger at level `warn` and never reads environment variables. To change that, pass your own logger:

```js
import { NostrWSClient, createLogger } from 'nostr-websocket-utils';

const client = new NostrWSClient('wss://relay.example.com', { logger: createLogger('relay', 'debug') });
```

## Documentation

API docs: <https://humanjavaenterprises.github.io/nostr-websocket-utils/>. Changes: [CHANGELOG.md](CHANGELOG.md).

## License

MIT, see [LICENSE](LICENSE).

## Support

☕ If this project saved you time or taught you something, you can [buy me a coffee](https://buymeacoffee.com/vveerrgg). Built and shared freely by [@vveerrgg](https://github.com/vveerrgg).
