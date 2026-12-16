[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / Emitter

# Class: Emitter\<E\>

Defined in: [relay/emitter.ts:9](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/emitter.ts#L9)

## Extended by

- [`RelayConnection`](RelayConnection.md)
- [`RelayPool`](RelayPool.md)

## Type Parameters

### E

`E` *extends* `EventMap`

## Constructors

### Constructor

> **new Emitter**\<`E`\>(): `Emitter`\<`E`\>

#### Returns

`Emitter`\<`E`\>

## Properties

### listeners

> `private` `readonly` **listeners**: `Map`\<keyof `E`, `Set`\<`E`\[keyof `E`\]\>\>

Defined in: [relay/emitter.ts:10](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/emitter.ts#L10)

## Methods

### on()

> **on**\<`K`\>(`event`, `fn`): () => `void`

Defined in: [relay/emitter.ts:13](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/emitter.ts#L13)

Add a listener. Returns a function that removes it.

#### Type Parameters

##### K

`K` *extends* `string` \| `number` \| `symbol`

#### Parameters

##### event

`K`

##### fn

`E`\[`K`\]

#### Returns

() => `void`

***

### emit()

> `protected` **emit**\<`K`\>(`event`, ...`args`): `void`

Defined in: [relay/emitter.ts:22](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/emitter.ts#L22)

#### Type Parameters

##### K

`K` *extends* `string` \| `number` \| `symbol`

#### Parameters

##### event

`K`

##### args

...`Parameters`\<`E`\[`K`\]\>

#### Returns

`void`

***

### removeAllListeners()

> `protected` **removeAllListeners**(): `void`

Defined in: [relay/emitter.ts:38](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/emitter.ts#L38)

#### Returns

`void`
