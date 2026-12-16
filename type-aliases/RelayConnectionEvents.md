[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / RelayConnectionEvents

# Type Alias: RelayConnectionEvents

> **RelayConnectionEvents** = `object`

Defined in: [relay/connection.ts:57](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L57)

## Properties

### state

> **state**: (`state`, `prev`) => `void`

Defined in: [relay/connection.ts:58](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L58)

#### Parameters

##### state

[`RelayState`](RelayState.md)

##### prev

[`RelayState`](RelayState.md)

#### Returns

`void`

***

### notice

> **notice**: (`message`) => `void`

Defined in: [relay/connection.ts:59](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L59)

#### Parameters

##### message

`string`

#### Returns

`void`

***

### auth

> **auth**: (`challenge`) => `void`

Defined in: [relay/connection.ts:61](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L61)

NIP-42 challenge. Answer with `sendRaw(["AUTH", signedEvent])`.

#### Parameters

##### challenge

`string`

#### Returns

`void`

***

### stall

> **stall**: () => `void`

Defined in: [relay/connection.ts:63](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L63)

The watchdog saw no traffic in time; a reconnect follows.

#### Returns

`void`

***

### error

> **error**: (`error`) => `void`

Defined in: [relay/connection.ts:64](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L64)

#### Parameters

##### error

`Error`

#### Returns

`void`

***

### message

> **message**: (`frame`, `raw`) => `void`

Defined in: [relay/connection.ts:66](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L66)

Every valid frame received, with its raw text.

#### Parameters

##### frame

[`NostrWSMessage`](NostrWSMessage.md)

##### raw

`string`

#### Returns

`void`
