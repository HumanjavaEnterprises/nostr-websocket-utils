[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / NostrWSOptions

# Interface: NostrWSOptions

Defined in: [types/index.ts:56](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L56)

WebSocket client options

## Properties

### socketFactory?

> `optional` **socketFactory?**: [`SocketFactory`](../type-aliases/SocketFactory.md)

Defined in: [types/index.ts:57](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L57)

***

### connectionTimeout?

> `optional` **connectionTimeout?**: `number`

Defined in: [types/index.ts:58](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L58)

***

### retryAttempts?

> `optional` **retryAttempts?**: `number`

Defined in: [types/index.ts:59](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L59)

***

### retryDelay?

> `optional` **retryDelay?**: `number`

Defined in: [types/index.ts:60](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L60)

***

### onMessage?

> `optional` **onMessage?**: (`message`) => `void`

Defined in: [types/index.ts:61](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L61)

#### Parameters

##### message

`string`

#### Returns

`void`

***

### onError?

> `optional` **onError?**: (`error`) => `void`

Defined in: [types/index.ts:62](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L62)

#### Parameters

##### error

`Error`

#### Returns

`void`

***

### retry?

> `optional` **retry?**: `Partial`\<[`RetryConfig`](RetryConfig.md)\>

Defined in: [types/index.ts:63](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L63)

***

### queue?

> `optional` **queue?**: `Partial`\<[`QueueConfig`](QueueConfig.md)\>

Defined in: [types/index.ts:64](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L64)

***

### heartbeat?

> `optional` **heartbeat?**: `Partial`\<[`HeartbeatConfig`](HeartbeatConfig.md)\>

Defined in: [types/index.ts:65](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L65)

***

### autoReconnect?

> `optional` **autoReconnect?**: `boolean`

Defined in: [types/index.ts:66](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L66)

***

### bufferMessages?

> `optional` **bufferMessages?**: `boolean`

Defined in: [types/index.ts:67](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L67)

***

### cleanStaleMessages?

> `optional` **cleanStaleMessages?**: `boolean`

Defined in: [types/index.ts:68](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L68)

***

### logger?

> `optional` **logger?**: [`Logger`](Logger.md)

Defined in: [types/index.ts:69](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L69)
