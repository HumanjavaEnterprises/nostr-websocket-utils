[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / RelayConnectionOptions

# Interface: RelayConnectionOptions

Defined in: [relay/connection.ts:35](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L35)

## Extended by

- [`RelayPoolOptions`](RelayPoolOptions.md)

## Properties

### socketFactory?

> `optional` **socketFactory?**: [`SocketFactory`](../type-aliases/SocketFactory.md)

Defined in: [relay/connection.ts:37](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L37)

Socket constructor. Defaults to the platform `WebSocket`.

***

### logger?

> `optional` **logger?**: [`Logger`](Logger.md)

Defined in: [relay/connection.ts:39](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L39)

Logger (pino-compatible). Defaults to silent.

***

### reconnect?

> `optional` **reconnect?**: `false` \| [`ReconnectOptions`](ReconnectOptions.md)

Defined in: [relay/connection.ts:41](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L41)

Reconnect policy, or `false` to never reconnect automatically.

***

### connectTimeoutMs?

> `optional` **connectTimeoutMs?**: `number`

Defined in: [relay/connection.ts:43](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L43)

Give up on a socket that has not opened after this many ms. Default 10000.

***

### stallTimeoutMs?

> `optional` **stallTimeoutMs?**: `number`

Defined in: [relay/connection.ts:48](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L48)

While at least one subscription is active, reconnect if nothing arrives
from the relay for this many ms. Default 60000; 0 disables.

***

### publishTimeoutMs?

> `optional` **publishTimeoutMs?**: `number`

Defined in: [relay/connection.ts:50](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L50)

Reject a publish with no OK after this many ms (queue time included). Default 10000.

***

### maxQueue?

> `optional` **maxQueue?**: `number`

Defined in: [relay/connection.ts:52](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L52)

Maximum frames held while disconnected. Default 100.

***

### maxMessageBytes?

> `optional` **maxMessageBytes?**: `number`

Defined in: [relay/connection.ts:54](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L54)

Drop inbound frames larger than this many bytes (UTF-8). Default 524288 (512 KiB).
