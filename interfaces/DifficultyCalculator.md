[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / DifficultyCalculator

# Interface: DifficultyCalculator

Defined in: [nips/nip-13.ts:156](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/nips/nip-13.ts#L156)

Dynamic difficulty calculator based on event type and content

## Methods

### calculateRequiredDifficulty()

> **calculateRequiredDifficulty**(`event`): `number`

Defined in: [nips/nip-13.ts:162](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/nips/nip-13.ts#L162)

Calculates required difficulty for an event

#### Parameters

##### event

`Record`\<`string`, `unknown`\>

Event to check

#### Returns

`number`

Required number of leading zero bits
