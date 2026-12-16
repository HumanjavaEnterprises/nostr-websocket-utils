[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / RelayPoolEvents

# Type Alias: RelayPoolEvents

> **RelayPoolEvents** = `object`

Defined in: [relay/pool.ts:25](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L25)

## Properties

### state

> **state**: (`url`, `state`, `prev`) => `void`

Defined in: [relay/pool.ts:26](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L26)

#### Parameters

##### url

`string`

##### state

[`RelayState`](RelayState.md)

##### prev

[`RelayState`](RelayState.md)

#### Returns

`void`

***

### notice

> **notice**: (`url`, `message`) => `void`

Defined in: [relay/pool.ts:27](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L27)

#### Parameters

##### url

`string`

##### message

`string`

#### Returns

`void`

***

### auth

> **auth**: (`url`, `challenge`) => `void`

Defined in: [relay/pool.ts:28](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L28)

#### Parameters

##### url

`string`

##### challenge

`string`

#### Returns

`void`

***

### stall

> **stall**: (`url`) => `void`

Defined in: [relay/pool.ts:29](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L29)

#### Parameters

##### url

`string`

#### Returns

`void`

***

### error

> **error**: (`url`, `error`) => `void`

Defined in: [relay/pool.ts:30](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L30)

#### Parameters

##### url

`string`

##### error

`Error`

#### Returns

`void`
