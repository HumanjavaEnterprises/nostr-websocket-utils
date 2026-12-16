[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / SubscribeHandlers

# Interface: SubscribeHandlers

Defined in: [relay/types.ts:64](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L64)

## Properties

### onEvent

> **onEvent**: (`event`, `relay`) => `void`

Defined in: [relay/types.ts:66](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L66)

Called for each event delivered on this subscription.

#### Parameters

##### event

[`RelayEvent`](RelayEvent.md)

##### relay

`string`

#### Returns

`void`

***

### onEose?

> `optional` **onEose?**: () => `void`

Defined in: [relay/types.ts:68](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L68)

Called once, when stored events are exhausted (EOSE).

#### Returns

`void`

***

### onClosed?

> `optional` **onClosed?**: (`reason`, `relay`) => `void`

Defined in: [relay/types.ts:70](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L70)

Called when the relay ends the subscription with `["CLOSED", id, reason]`.

#### Parameters

##### reason

`string`

##### relay

`string`

#### Returns

`void`
