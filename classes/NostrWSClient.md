[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / NostrWSClient

# Class: NostrWSClient

Defined in: [core/client.ts:21](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L21)

NostrWSClient handles a WebSocket connection to one of several Nostr relays,
failing over between them. REQ subscriptions sent through `sendMessage` are
re-sent after a reconnect; CLOSE removes them.

## Constructors

### Constructor

> **new NostrWSClient**(`relays`, `options?`): `NostrWSClient`

Defined in: [core/client.ts:43](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L43)

#### Parameters

##### relays

`string` \| `string`[]

One relay URL or a non-empty list to fail over between

##### options?

[`NostrWSClientOptions`](../interfaces/NostrWSClientOptions.md) = `{}`

Client options

#### Returns

`NostrWSClient`

## Properties

### conn

> `private` **conn**: [`RelayConnection`](RelayConnection.md) \| `null` = `null`

Defined in: [core/client.ts:22](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L22)

***

### logger

> `private` `readonly` **logger**: [`Logger`](../interfaces/Logger.md)

Defined in: [core/client.ts:23](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L23)

***

### connectionState

> `private` **connectionState**: [`ConnectionState`](../enumerations/ConnectionState.md) = `ConnectionState.DISCONNECTED`

Defined in: [core/client.ts:24](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L24)

***

### reconnectAttempts

> `private` **reconnectAttempts**: `number` = `0`

Defined in: [core/client.ts:25](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L25)

***

### rotation

> `private` **rotation**: `number` = `0`

Defined in: [core/client.ts:26](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L26)

***

### reconnectTimeout

> `private` **reconnectTimeout**: `Timeout` \| `null` = `null`

Defined in: [core/client.ts:27](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L27)

***

### buffer

> `private` `readonly` **buffer**: [`NostrWSMessage`](../type-aliases/NostrWSMessage.md)[] = `[]`

Defined in: [core/client.ts:28](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L28)

***

### subs

> `private` `readonly` **subs**: `Map`\<`string`, [`NostrWSMessage`](../type-aliases/NostrWSMessage.md)\>

Defined in: [core/client.ts:29](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L29)

***

### relayUrls

> `private` `readonly` **relayUrls**: `string`[]

Defined in: [core/client.ts:31](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L31)

***

### connectedAt

> `private` **connectedAt**: `number` = `0`

Defined in: [core/client.ts:33](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L33)

When the current connection opened (ms epoch), or 0.

***

### opening

> `private` **opening**: [`RelayConnection`](RelayConnection.md) \| `null` = `null`

Defined in: [core/client.ts:35](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L35)

Socket still opening, closed by disconnect().

***

### generation

> `private` **generation**: `number` = `0`

Defined in: [core/client.ts:37](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L37)

Bumped by disconnect() so an in-flight connect() cannot install itself afterwards.

***

### options

> `private` `readonly` **options**: [`NostrWSClientOptions`](../interfaces/NostrWSClientOptions.md) = `{}`

Defined in: [core/client.ts:45](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L45)

Client options

## Methods

### connect()

> **connect**(): `Promise`\<`void`\>

Defined in: [core/client.ts:55](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L55)

Connect to the first reachable relay.

#### Returns

`Promise`\<`void`\>

***

### connectTo()

> `private` **connectTo**(`url`, `generation`): `Promise`\<`void`\>

Defined in: [core/client.ts:94](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L94)

#### Parameters

##### url

`string`

##### generation

`number`

#### Returns

`Promise`\<`void`\>

***

### disconnect()

> **disconnect**(): `Promise`\<`void`\>

Defined in: [core/client.ts:143](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L143)

Disconnect from the relay. Pending reconnects are cancelled.

#### Returns

`Promise`\<`void`\>

***

### sendMessage()

> **sendMessage**(`message`): `Promise`\<`void`\>

Defined in: [core/client.ts:163](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L163)

Send a raw NIP-01 message. Held (bounded by `queueSize`) while
reconnecting and sent once connected.

#### Parameters

##### message

[`NostrWSMessage`](../type-aliases/NostrWSMessage.md)

#### Returns

`Promise`\<`void`\>

***

### handleDisconnect()

> `private` **handleDisconnect**(): `void`

Defined in: [core/client.ts:187](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L187)

#### Returns

`void`

***

### setState()

> `private` **setState**(`state`): `void`

Defined in: [core/client.ts:210](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L210)

#### Parameters

##### state

[`ConnectionState`](../enumerations/ConnectionState.md)

#### Returns

`void`

***

### getConnectionState()

> **getConnectionState**(): [`ConnectionState`](../enumerations/ConnectionState.md)

Defined in: [core/client.ts:219](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/client.ts#L219)

Get the current connection state

#### Returns

[`ConnectionState`](../enumerations/ConnectionState.md)
