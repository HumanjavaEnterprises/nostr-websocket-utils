[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / NostrWSClientOptions

# Interface: NostrWSClientOptions

Defined in: [types/client.ts:13](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/client.ts#L13)

NostrWSClient configuration options

## Properties

### logger?

> `optional` **logger?**: [`Logger`](Logger.md)

Defined in: [types/client.ts:15](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/client.ts#L15)

Logger (pino-compatible). Defaults to silent.

***

### socketFactory?

> `optional` **socketFactory?**: [`SocketFactory`](../type-aliases/SocketFactory.md)

Defined in: [types/client.ts:17](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/client.ts#L17)

Socket constructor. Defaults to the platform `WebSocket`.

***

### connectionTimeout?

> `optional` **connectionTimeout?**: `number`

Defined in: [types/client.ts:19](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/client.ts#L19)

Connection timeout per relay in ms. Default 5000.

***

### retryAttempts?

> `optional` **retryAttempts?**: `number`

Defined in: [types/client.ts:24](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/client.ts#L24)

Reconnect attempts after a dropped connection. Default Infinity
(0 disables). Backoff is exponential with full jitter, capped at 30 s.

***

### retryDelay?

> `optional` **retryDelay?**: `number`

Defined in: [types/client.ts:26](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/client.ts#L26)

First backoff ceiling in ms. Default 1000.

***

### stableConnectionMs?

> `optional` **stableConnectionMs?**: `number`

Defined in: [types/client.ts:32](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/client.ts#L32)

A connection must stay up this many ms before the reconnect budget and
backoff reset. Default 5000, so a relay that accepts and then drops is not
retried forever.

***

### queueSize?

> `optional` **queueSize?**: `number`

Defined in: [types/client.ts:34](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/client.ts#L34)

Maximum messages held while disconnected. Default 100.

***

### ~~maxRetries?~~

> `optional` **maxRetries?**: `number`

Defined in: [types/client.ts:36](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/client.ts#L36)

#### Deprecated

No effect since 0.6.0; queued messages are sent once on reconnect.

***

### onMessage?

> `optional` **onMessage?**: (`message`) => `void`

Defined in: [types/client.ts:38](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/client.ts#L38)

Raw message callback, called with each valid frame's text.

#### Parameters

##### message

`string`

#### Returns

`void`

***

### onError?

> `optional` **onError?**: (`error`) => `void`

Defined in: [types/client.ts:40](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/client.ts#L40)

Error callback.

#### Parameters

##### error

`Error`

#### Returns

`void`

***

### onStateChange?

> `optional` **onStateChange?**: (`state`) => `void`

Defined in: [types/client.ts:42](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/client.ts#L42)

Connection state callback.

#### Parameters

##### state

[`ConnectionState`](../enumerations/ConnectionState.md)

#### Returns

`void`
