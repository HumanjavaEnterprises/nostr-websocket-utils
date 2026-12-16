[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / verifyDelegation

# Function: verifyDelegation()

> **verifyDelegation**(`delegatorPubkey`, `delegateePubkey`, `token`, `conditions`): `Promise`\<`boolean`\>

Defined in: [nips/nip-26.ts:112](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/nips/nip-26.ts#L112)

Verify a delegation token against the delegator's public key.

## Parameters

### delegatorPubkey

`string`

### delegateePubkey

`string`

### token

`string`

### conditions

`string` \| `DelegationConditions`

## Returns

`Promise`\<`boolean`\>
