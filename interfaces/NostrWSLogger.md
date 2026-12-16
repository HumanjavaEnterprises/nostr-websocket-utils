[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / NostrWSLogger

# Interface: NostrWSLogger

Defined in: [types/logger.ts:32](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/logger.ts#L32)

Extended logger interface with WebSocket-specific methods

## Extends

- [`Logger`](Logger.md)

## Properties

### debug

> **debug**: [`LogFn`](../type-aliases/LogFn.md)

Defined in: [types/logger.ts:13](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/logger.ts#L13)

#### Inherited from

[`Logger`](Logger.md).[`debug`](Logger.md#debug)

***

### info

> **info**: [`LogFn`](../type-aliases/LogFn.md)

Defined in: [types/logger.ts:14](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/logger.ts#L14)

#### Inherited from

[`Logger`](Logger.md).[`info`](Logger.md#info)

***

### warn

> **warn**: [`LogFn`](../type-aliases/LogFn.md)

Defined in: [types/logger.ts:15](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/logger.ts#L15)

#### Inherited from

[`Logger`](Logger.md).[`warn`](Logger.md#warn)

***

### error

> **error**: [`LogFn`](../type-aliases/LogFn.md)

Defined in: [types/logger.ts:16](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/logger.ts#L16)

#### Inherited from

[`Logger`](Logger.md).[`error`](Logger.md#error)

## Methods

### wsConnect()

> **wsConnect**(`context`): `void`

Defined in: [types/logger.ts:36](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/logger.ts#L36)

Log WebSocket connection event

#### Parameters

##### context

[`WebSocketLogContext`](WebSocketLogContext.md)

#### Returns

`void`

***

### wsDisconnect()

> **wsDisconnect**(`context`): `void`

Defined in: [types/logger.ts:41](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/logger.ts#L41)

Log WebSocket disconnection event

#### Parameters

##### context

[`WebSocketLogContext`](WebSocketLogContext.md)

#### Returns

`void`

***

### wsMessage()

> **wsMessage**(`context`): `void`

Defined in: [types/logger.ts:46](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/logger.ts#L46)

Log WebSocket message event

#### Parameters

##### context

[`WebSocketLogContext`](WebSocketLogContext.md)

#### Returns

`void`

***

### wsError()

> **wsError**(`error`, `context`): `void`

Defined in: [types/logger.ts:51](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/logger.ts#L51)

Log WebSocket error event

#### Parameters

##### error

`Error`

##### context

[`WebSocketLogContext`](WebSocketLogContext.md)

#### Returns

`void`

***

### wsMetrics()

> **wsMetrics**(`metrics`, `context`): `void`

Defined in: [types/logger.ts:56](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/types/logger.ts#L56)

Log WebSocket metrics

#### Parameters

##### metrics

`Record`\<`string`, `unknown`\>

##### context

[`WebSocketLogContext`](WebSocketLogContext.md)

#### Returns

`void`
