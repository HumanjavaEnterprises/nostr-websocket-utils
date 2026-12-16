[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / SocketFactory

# Type Alias: SocketFactory

> **SocketFactory** = (`url`) => [`SocketLike`](../interfaces/SocketLike.md)

Defined in: [relay/types.ts:21](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L21)

Creates a socket for a relay URL. Defaults to `new globalThis.WebSocket(url)`.

## Parameters

### url

`string`

## Returns

[`SocketLike`](../interfaces/SocketLike.md)
