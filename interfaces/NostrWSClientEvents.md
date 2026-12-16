[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / NostrWSClientEvents

# Interface: NostrWSClientEvents

Defined in: [types/index.ts:90](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L90)

Events emitted by the NostrWSClient

## Properties

### connect

> **connect**: () => `void`

Defined in: [types/index.ts:94](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L94)

Emitted when the client connects to the relay

#### Returns

`void`

***

### disconnect

> **disconnect**: () => `void`

Defined in: [types/index.ts:99](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L99)

Emitted when the client disconnects from the relay

#### Returns

`void`

***

### reconnect

> **reconnect**: () => `void`

Defined in: [types/index.ts:104](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L104)

Emitted when the client reconnects to the relay

#### Returns

`void`

***

### message

> **message**: (`message`) => `Promise`\<`void`\>

Defined in: [types/index.ts:110](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L110)

Emitted when a message is received from the relay

#### Parameters

##### message

[`NostrWSMessage`](../type-aliases/NostrWSMessage.md)

The received message

#### Returns

`Promise`\<`void`\>

***

### error

> **error**: (`error`) => `void`

Defined in: [types/index.ts:116](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L116)

Emitted when an error occurs

#### Parameters

##### error

`Error`

The error that occurred

#### Returns

`void`

***

### close

> **close**: () => `void`

Defined in: [types/index.ts:117](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L117)

#### Returns

`void`

***

### stateChange?

> `optional` **stateChange?**: (`state`) => `void`

Defined in: [types/index.ts:118](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L118)

#### Parameters

##### state

[`ConnectionState`](../enumerations/ConnectionState.md)

#### Returns

`void`

***

### heartbeat?

> `optional` **heartbeat?**: () => `void`

Defined in: [types/index.ts:119](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/index.ts#L119)

#### Returns

`void`
