[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / verifyEvent

# Function: verifyEvent()

> **verifyEvent**(`event`): `Promise`\<`boolean`\>

Defined in: [crypto/handlers.ts:92](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/crypto/handlers.ts#L92)

Verify an event's shape, id and BIP-340 signature. Resolves `false` for
anything that is not a correctly signed NIP-01 event. Never throws, never logs.

## Parameters

### event

`unknown`

Candidate event (any value)

## Returns

`Promise`\<`boolean`\>

Promise resolving to true only for a correctly signed event
