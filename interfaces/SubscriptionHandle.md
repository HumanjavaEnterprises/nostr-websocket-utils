[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / SubscriptionHandle

# Interface: SubscriptionHandle

Defined in: [relay/types.ts:78](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L78)

## Properties

### id

> `readonly` **id**: `string`

Defined in: [relay/types.ts:79](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L79)

## Methods

### close()

> **close**(): `void`

Defined in: [relay/types.ts:81](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L81)

Stop the subscription (sends CLOSE if connected). Idempotent.

#### Returns

`void`
