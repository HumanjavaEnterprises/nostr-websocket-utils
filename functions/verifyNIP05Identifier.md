[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / verifyNIP05Identifier

# Function: verifyNIP05Identifier()

> **verifyNIP05Identifier**(`identifier`, `pubkey`, `logger`, `options?`): `Promise`\<[`NIP05VerificationResult`](../interfaces/NIP05VerificationResult.md)\>

Defined in: [nips/nip-05.ts:50](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/nips/nip-05.ts#L50)

Verifies a NIP-05 identifier
Fetches `https://<domain>/.well-known/nostr.json?name=<name>` with a timeout,
refusing redirects (NIP-05: fetchers MUST ignore redirects). The domain must
be a plain DNS hostname (no path, query, port, credentials or IP literal).

## Parameters

### identifier

`string`

Internet identifier (user@domain.com)

### pubkey

`string`

Public key to verify (hex)

### logger

[`Logger`](../interfaces/Logger.md)

Logger instance

### options?

`timeoutMs` (default 10000)

#### timeoutMs?

`number`

## Returns

`Promise`\<[`NIP05VerificationResult`](../interfaces/NIP05VerificationResult.md)\>

Verification result
