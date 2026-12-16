[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / ReconnectOptions

# Interface: ReconnectOptions

Defined in: [relay/types.ts:84](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L84)

## Properties

### initialMs?

> `optional` **initialMs?**: `number`

Defined in: [relay/types.ts:86](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L86)

First backoff ceiling in ms. Default 500.

***

### maxMs?

> `optional` **maxMs?**: `number`

Defined in: [relay/types.ts:88](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L88)

Maximum backoff ceiling in ms. Default 30000.

***

### maxAttempts?

> `optional` **maxAttempts?**: `number`

Defined in: [relay/types.ts:90](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L90)

Attempts before giving up (state `failed`). Default Infinity.

***

### stableMs?

> `optional` **stableMs?**: `number`

Defined in: [relay/types.ts:96](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L96)

A socket must stay open this many ms before the attempt count and backoff
reset. Default 5000. Inbound frames do not count, so a relay that accepts,
sends a NOTICE and drops still reaches `maxAttempts`.
