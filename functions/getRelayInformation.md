[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / getRelayInformation

# Function: getRelayInformation()

> **getRelayInformation**(`url`, `options?`): `Promise`\<[`RelayInformation`](../interfaces/RelayInformation.md)\>

Defined in: [nips/nip-11.ts:59](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/nips/nip-11.ts#L59)

Fetches a relay's NIP-11 information document: an HTTP GET on the relay's
own URL (ws->http, wss->https) with `Accept: application/nostr+json`.

## Parameters

### url

`string`

Relay URL (ws:// or wss://)

### options?

`timeoutMs` (default 10000)

#### timeoutMs?

`number`

## Returns

`Promise`\<[`RelayInformation`](../interfaces/RelayInformation.md)\>

Relay information
