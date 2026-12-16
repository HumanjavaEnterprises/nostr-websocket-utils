[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / RelayPool

# Class: RelayPool

Defined in: [relay/pool.ts:35](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L35)

## Extends

- [`Emitter`](Emitter.md)\<[`RelayPoolEvents`](../type-aliases/RelayPoolEvents.md)\>

## Constructors

### Constructor

> **new RelayPool**(`urls`, `options?`): `RelayPool`

Defined in: [relay/pool.ts:40](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L40)

#### Parameters

##### urls

`string`[]

##### options?

[`RelayPoolOptions`](../interfaces/RelayPoolOptions.md) = `{}`

#### Returns

`RelayPool`

#### Overrides

[`Emitter`](Emitter.md).[`constructor`](Emitter.md#constructor)

## Properties

### relays

> `private` `readonly` **relays**: `Map`\<`string`, [`RelayConnection`](RelayConnection.md)\>

Defined in: [relay/pool.ts:36](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L36)

***

### eoseTimeoutMs

> `private` `readonly` **eoseTimeoutMs**: `number`

Defined in: [relay/pool.ts:37](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L37)

***

### dedupeSize

> `private` `readonly` **dedupeSize**: `number`

Defined in: [relay/pool.ts:38](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L38)

## Accessors

### urls

#### Get Signature

> **get** **urls**(): `string`[]

Defined in: [relay/pool.ts:56](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L56)

Relay URLs in this pool.

##### Returns

`string`[]

## Methods

### on()

> **on**\<`K`\>(`event`, `fn`): () => `void`

Defined in: [relay/emitter.ts:13](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/emitter.ts#L13)

Add a listener. Returns a function that removes it.

#### Type Parameters

##### K

`K` *extends* keyof [`RelayPoolEvents`](../type-aliases/RelayPoolEvents.md)

#### Parameters

##### event

`K`

##### fn

[`RelayPoolEvents`](../type-aliases/RelayPoolEvents.md)\[`K`\]

#### Returns

() => `void`

#### Inherited from

[`Emitter`](Emitter.md).[`on`](Emitter.md#on)

***

### emit()

> `protected` **emit**\<`K`\>(`event`, ...`args`): `void`

Defined in: [relay/emitter.ts:22](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/emitter.ts#L22)

#### Type Parameters

##### K

`K` *extends* keyof [`RelayPoolEvents`](../type-aliases/RelayPoolEvents.md)

#### Parameters

##### event

`K`

##### args

...`Parameters`\<[`RelayPoolEvents`](../type-aliases/RelayPoolEvents.md)\[`K`\]\>

#### Returns

`void`

#### Inherited from

[`Emitter`](Emitter.md).[`emit`](Emitter.md#emit)

***

### removeAllListeners()

> `protected` **removeAllListeners**(): `void`

Defined in: [relay/emitter.ts:38](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/emitter.ts#L38)

#### Returns

`void`

#### Inherited from

[`Emitter`](Emitter.md).[`removeAllListeners`](Emitter.md#removealllisteners)

***

### relay()

> **relay**(`url`): [`RelayConnection`](RelayConnection.md) \| `undefined`

Defined in: [relay/pool.ts:61](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L61)

The connection for one relay (for per-relay control or AUTH).

#### Parameters

##### url

`string`

#### Returns

[`RelayConnection`](RelayConnection.md) \| `undefined`

***

### states()

> **states**(): `Record`\<`string`, [`RelayState`](../type-aliases/RelayState.md)\>

Defined in: [relay/pool.ts:66](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L66)

Current state of every relay.

#### Returns

`Record`\<`string`, [`RelayState`](../type-aliases/RelayState.md)\>

***

### connect()

> **connect**(): `Promise`\<`void`\>

Defined in: [relay/pool.ts:73](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L73)

Connect every relay. Resolves when at least one is open; rejects if all fail.

#### Returns

`Promise`\<`void`\>

***

### subscribe()

> **subscribe**(`filters`, `handlers`, `opts?`): [`SubscriptionHandle`](../interfaces/SubscriptionHandle.md)

Defined in: [relay/pool.ts:81](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L81)

Subscribe on every relay. Events are de-duplicated by id. `onEose` fires
once, when every relay has sent EOSE (or is down) or after `eoseTimeoutMs`.

#### Parameters

##### filters

[`Filter`](../interfaces/Filter.md)[]

##### handlers

[`SubscribeHandlers`](../interfaces/SubscribeHandlers.md)

##### opts?

[`SubscribeOptions`](../interfaces/SubscribeOptions.md) = `{}`

#### Returns

[`SubscriptionHandle`](../interfaces/SubscriptionHandle.md)

***

### publish()

> **publish**(`event`): `Promise`\<[`PublishResult`](../interfaces/PublishResult.md)[]\>

Defined in: [relay/pool.ts:146](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L146)

Publish to every relay. One result per relay; failures become `accepted: false`.

#### Parameters

##### event

[`RelayEvent`](../interfaces/RelayEvent.md)

#### Returns

`Promise`\<[`PublishResult`](../interfaces/PublishResult.md)[]\>

***

### pause()

> **pause**(): `void`

Defined in: [relay/pool.ts:161](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L161)

Pause every relay (e.g. app in background).

#### Returns

`void`

***

### resume()

> **resume**(): `void`

Defined in: [relay/pool.ts:166](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L166)

Resume every paused or failed relay.

#### Returns

`void`

***

### close()

> **close**(): `void`

Defined in: [relay/pool.ts:171](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/pool.ts#L171)

Close every relay for good.

#### Returns

`void`
