[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / relayInfoUrl

# Function: relayInfoUrl()

> **relayInfoUrl**(`url`): `string`

Defined in: [nips/nip-11.ts:42](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/nips/nip-11.ts#L42)

Convert a relay's ws(s):// URL to the http(s):// URL its NIP-11 document is served from.

## Parameters

### url

`string`

## Returns

`string`

## Throws

if the URL is not ws://, wss://, http:// or https://
