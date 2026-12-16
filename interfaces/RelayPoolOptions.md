[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / RelayPoolOptions

# Interface: RelayPoolOptions

Defined in: [relay/pool.ts:18](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L18)

## Extends

- [`RelayConnectionOptions`](RelayConnectionOptions.md)

## Properties

### socketFactory?

> `optional` **socketFactory?**: [`SocketFactory`](../type-aliases/SocketFactory.md)

Defined in: [relay/connection.ts:37](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L37)

Socket constructor. Defaults to the platform `WebSocket`.

#### Inherited from

[`RelayConnectionOptions`](RelayConnectionOptions.md).[`socketFactory`](RelayConnectionOptions.md#socketfactory)

***

### logger?

> `optional` **logger?**: [`Logger`](Logger.md)

Defined in: [relay/connection.ts:39](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L39)

Logger (pino-compatible). Defaults to silent.

#### Inherited from

[`RelayConnectionOptions`](RelayConnectionOptions.md).[`logger`](RelayConnectionOptions.md#logger)

***

### reconnect?

> `optional` **reconnect?**: `false` \| [`ReconnectOptions`](ReconnectOptions.md)

Defined in: [relay/connection.ts:41](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L41)

Reconnect policy, or `false` to never reconnect automatically.

#### Inherited from

[`RelayConnectionOptions`](RelayConnectionOptions.md).[`reconnect`](RelayConnectionOptions.md#reconnect)

***

### connectTimeoutMs?

> `optional` **connectTimeoutMs?**: `number`

Defined in: [relay/connection.ts:43](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L43)

Give up on a socket that has not opened after this many ms. Default 10000.

#### Inherited from

[`RelayConnectionOptions`](RelayConnectionOptions.md).[`connectTimeoutMs`](RelayConnectionOptions.md#connecttimeoutms)

***

### stallTimeoutMs?

> `optional` **stallTimeoutMs?**: `number`

Defined in: [relay/connection.ts:48](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L48)

While at least one subscription is active, reconnect if nothing arrives
from the relay for this many ms. Default 60000; 0 disables.

#### Inherited from

[`RelayConnectionOptions`](RelayConnectionOptions.md).[`stallTimeoutMs`](RelayConnectionOptions.md#stalltimeoutms)

***

### publishTimeoutMs?

> `optional` **publishTimeoutMs?**: `number`

Defined in: [relay/connection.ts:50](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L50)

Reject a publish with no OK after this many ms (queue time included). Default 10000.

#### Inherited from

[`RelayConnectionOptions`](RelayConnectionOptions.md).[`publishTimeoutMs`](RelayConnectionOptions.md#publishtimeoutms)

***

### maxQueue?

> `optional` **maxQueue?**: `number`

Defined in: [relay/connection.ts:52](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L52)

Maximum frames held while disconnected. Default 100.

#### Inherited from

[`RelayConnectionOptions`](RelayConnectionOptions.md).[`maxQueue`](RelayConnectionOptions.md#maxqueue)

***

### maxMessageBytes?

> `optional` **maxMessageBytes?**: `number`

Defined in: [relay/connection.ts:54](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L54)

Drop inbound frames larger than this many bytes (UTF-8). Default 524288 (512 KiB).

#### Inherited from

[`RelayConnectionOptions`](RelayConnectionOptions.md).[`maxMessageBytes`](RelayConnectionOptions.md#maxmessagebytes)

***

### eoseTimeoutMs?

> `optional` **eoseTimeoutMs?**: `number`

Defined in: [relay/pool.ts:20](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L20)

Fire `onEose` after this many ms even if some relays never sent EOSE. Default 5000.

***

### dedupeSize?

> `optional` **dedupeSize?**: `number`

Defined in: [relay/pool.ts:22](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L22)

How many event ids each subscription remembers for de-duplication. Default 2000.
