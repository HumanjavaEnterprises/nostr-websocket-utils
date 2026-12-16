[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / validateEventPoW

# Function: validateEventPoW()

> **validateEventPoW**(`message`, `minDifficulty`, `logger`): `boolean`

Defined in: [nips/nip-13.ts:113](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/nips/nip-13.ts#L113)

Validates proof of work for an event

## Parameters

### message

[`NostrWSMessage`](../type-aliases/NostrWSMessage.md)

Message containing event

### minDifficulty

`number`

Minimum required difficulty

### logger

[`Logger`](../interfaces/Logger.md)

Logger instance

## Returns

`boolean`

True if proof of work is valid
