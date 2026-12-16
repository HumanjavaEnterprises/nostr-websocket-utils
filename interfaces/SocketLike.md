[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / SocketLike

# Interface: SocketLike

Defined in: [relay/types.ts:10](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L10)

The subset of the WHATWG WebSocket the relay client needs. The platform
`WebSocket` (browsers, React Native, Node 22+, Deno, Bun, workers) satisfies it.

## Properties

### readyState

> `readonly` **readyState**: `number`

Defined in: [relay/types.ts:11](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L11)

***

### onopen

> **onopen**: ((`ev`) => `void`) \| `null`

Defined in: [relay/types.ts:14](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L14)

***

### onmessage

> **onmessage**: ((`ev`) => `void`) \| `null`

Defined in: [relay/types.ts:15](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L15)

***

### onclose

> **onclose**: ((`ev`) => `void`) \| `null`

Defined in: [relay/types.ts:16](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L16)

***

### onerror

> **onerror**: ((`ev`) => `void`) \| `null`

Defined in: [relay/types.ts:17](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L17)

## Methods

### send()

> **send**(`data`): `void`

Defined in: [relay/types.ts:12](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L12)

#### Parameters

##### data

`string`

#### Returns

`void`

***

### close()

> **close**(`code?`, `reason?`): `void`

Defined in: [relay/types.ts:13](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L13)

#### Parameters

##### code?

`number`

##### reason?

`string`

#### Returns

`void`
