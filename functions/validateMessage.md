[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / validateMessage

# Function: validateMessage()

> **validateMessage**(`message`): `boolean`

Defined in: [nips/nip-01.ts:56](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/nips/nip-01.ts#L56)

Validates the SHAPE of a message according to NIP-01 wire specifications
(it never verifies signatures; see `verifyEvent`).
Accepts both client->relay messages (EVENT / REQ / CLOSE / AUTH / COUNT) and
relay->client messages (EVENT / NOTICE / EOSE / OK / CLOSED / AUTH / COUNT).
Unknown types, including inherited property names such as `toString` or
`__proto__`, are rejected.

## Parameters

### message

[`NostrWSMessage`](../type-aliases/NostrWSMessage.md)

## Returns

`boolean`
