[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / ConnectionClosedError

# Class: ConnectionClosedError

Defined in: [relay/types.ts:108](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L108)

Raised for publishes still pending when a connection is closed or fails.

## Extends

- `Error`

## Constructors

### Constructor

> **new ConnectionClosedError**(`message?`): `ConnectionClosedError`

Defined in: [relay/types.ts:109](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L109)

#### Parameters

##### message?

`string` = `'Relay connection closed'`

#### Returns

`ConnectionClosedError`

#### Overrides

`Error.constructor`
