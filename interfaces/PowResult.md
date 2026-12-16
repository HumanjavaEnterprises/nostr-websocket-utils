[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / PowResult

# Interface: PowResult

Defined in: [nips/nip-13.ts:34](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/nips/nip-13.ts#L34)

Result of mining proof of work.

## Properties

### id

> **id**: `string`

Defined in: [nips/nip-13.ts:36](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/nips/nip-13.ts#L36)

The mined event id (sha256 of the NIP-01 serialization including the nonce tag)

***

### nonce

> **nonce**: `number`

Defined in: [nips/nip-13.ts:38](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/nips/nip-13.ts#L38)

The winning nonce

***

### tags

> **tags**: `string`[][]

Defined in: [nips/nip-13.ts:40](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/nips/nip-13.ts#L40)

The event tags including the committed ["nonce", <n>, <target>] tag
