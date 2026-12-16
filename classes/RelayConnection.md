[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / RelayConnection

# Class: RelayConnection

Defined in: [relay/connection.ts:106](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L106)

## Extends

- [`Emitter`](Emitter.md)\<[`RelayConnectionEvents`](../type-aliases/RelayConnectionEvents.md)\>

## Constructors

### Constructor

> **new RelayConnection**(`url`, `options?`): `RelayConnection`

Defined in: [relay/connection.ts:132](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L132)

#### Parameters

##### url

`string`

##### options?

[`RelayConnectionOptions`](../interfaces/RelayConnectionOptions.md) = `{}`

#### Returns

`RelayConnection`

#### Overrides

[`Emitter`](Emitter.md).[`constructor`](Emitter.md#constructor)

## Properties

### url

> `readonly` **url**: `string`

Defined in: [relay/connection.ts:107](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L107)

***

### ws

> `private` **ws**: [`SocketLike`](../interfaces/SocketLike.md) \| `null` = `null`

Defined in: [relay/connection.ts:109](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L109)

***

### \_state

> `private` **\_state**: [`RelayState`](../type-aliases/RelayState.md) = `'idle'`

Defined in: [relay/connection.ts:110](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L110)

***

### attempts

> `private` **attempts**: `number` = `0`

Defined in: [relay/connection.ts:111](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L111)

***

### reconnectTimer

> `private` **reconnectTimer**: `Timeout` \| `null` = `null`

Defined in: [relay/connection.ts:112](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L112)

***

### watchdogTimer

> `private` **watchdogTimer**: `Timeout` \| `null` = `null`

Defined in: [relay/connection.ts:113](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L113)

***

### connectTimer

> `private` **connectTimer**: `Timeout` \| `null` = `null`

Defined in: [relay/connection.ts:114](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L114)

***

### waiters

> `private` **waiters**: `object`[] = `[]`

Defined in: [relay/connection.ts:115](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L115)

#### resolve

> **resolve**: () => `void`

##### Returns

`void`

#### reject

> **reject**: (`e`) => `void`

##### Parameters

###### e

`Error`

##### Returns

`void`

***

### subs

> `private` `readonly` **subs**: `Map`\<`string`, `Sub`\>

Defined in: [relay/connection.ts:117](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L117)

***

### pending

> `private` `readonly` **pending**: `Map`\<`string`, `Pending`\>

Defined in: [relay/connection.ts:118](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L118)

***

### queue

> `private` `readonly` **queue**: `Queued`[] = `[]`

Defined in: [relay/connection.ts:119](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L119)

***

### factory

> `private` `readonly` **factory**: [`SocketFactory`](../type-aliases/SocketFactory.md)

Defined in: [relay/connection.ts:121](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L121)

***

### log

> `private` `readonly` **log**: [`Logger`](../interfaces/Logger.md)

Defined in: [relay/connection.ts:122](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L122)

***

### reconnectOpts

> `private` `readonly` **reconnectOpts**: `Required`\<[`ReconnectOptions`](../interfaces/ReconnectOptions.md)\> \| `null`

Defined in: [relay/connection.ts:123](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L123)

***

### connectTimeoutMs

> `private` `readonly` **connectTimeoutMs**: `number`

Defined in: [relay/connection.ts:124](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L124)

***

### stallTimeoutMs

> `private` `readonly` **stallTimeoutMs**: `number`

Defined in: [relay/connection.ts:125](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L125)

***

### publishTimeoutMs

> `private` `readonly` **publishTimeoutMs**: `number`

Defined in: [relay/connection.ts:126](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L126)

***

### maxQueue

> `private` `readonly` **maxQueue**: `number`

Defined in: [relay/connection.ts:127](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L127)

***

### maxMessageBytes

> `private` `readonly` **maxMessageBytes**: `number`

Defined in: [relay/connection.ts:128](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L128)

***

### openedAt

> `private` **openedAt**: `number` = `0`

Defined in: [relay/connection.ts:130](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L130)

When the current socket opened (ms epoch), or 0.

## Accessors

### state

#### Get Signature

> **get** **state**(): [`RelayState`](../type-aliases/RelayState.md)

Defined in: [relay/connection.ts:154](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L154)

Current connection state.

##### Returns

[`RelayState`](../type-aliases/RelayState.md)

***

### subscriptionCount

#### Get Signature

> **get** **subscriptionCount**(): `number`

Defined in: [relay/connection.ts:159](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L159)

Number of active subscriptions.

##### Returns

`number`

***

### queueSize

#### Get Signature

> **get** **queueSize**(): `number`

Defined in: [relay/connection.ts:164](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L164)

Number of frames waiting for the socket to open.

##### Returns

`number`

## Methods

### connect()

> **connect**(): `Promise`\<`void`\>

Defined in: [relay/connection.ts:172](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L172)

Open the connection. Resolves when the socket is open; rejects if this
attempt fails (automatic reconnect, if enabled, keeps trying).

#### Returns

`Promise`\<`void`\>

***

### subscribe()

> **subscribe**(`filters`, `handlers`, `opts?`): [`SubscriptionHandle`](../interfaces/SubscriptionHandle.md)

Defined in: [relay/connection.ts:189](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L189)

Subscribe with NIP-01 filters. The subscription is sent now if connected
and re-sent after every reconnect until closed.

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

> **publish**(`event`): `Promise`\<[`PublishResult`](../interfaces/PublishResult.md)\>

Defined in: [relay/connection.ts:209](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L209)

Publish a signed event. Resolves with the relay's OK result
(`accepted: false` is a normal result, not an error). Rejects on timeout,
queue overflow, or close.

#### Parameters

##### event

[`RelayEvent`](../interfaces/RelayEvent.md)

#### Returns

`Promise`\<[`PublishResult`](../interfaces/PublishResult.md)\>

***

### sendRaw()

> **sendRaw**(`frame`): `void`

Defined in: [relay/connection.ts:229](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L229)

Send any frame (e.g. AUTH). Queued while disconnected.

#### Parameters

##### frame

`unknown`[] \| [`NostrWSMessage`](../type-aliases/NostrWSMessage.md)

#### Returns

`void`

***

### pause()

> **pause**(): `void`

Defined in: [relay/connection.ts:239](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L239)

Close the socket on purpose (e.g. app going to background). Subscriptions
and the queue are kept; nothing reconnects until `resume()`.

#### Returns

`void`

***

### resume()

> **resume**(): `void`

Defined in: [relay/connection.ts:248](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L248)

Reconnect now after `pause()` (or a failure), restoring subscriptions.

#### Returns

`void`

***

### close()

> **close**(): `void`

Defined in: [relay/connection.ts:255](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L255)

Close for good: ends subscriptions, rejects pending publishes.

#### Returns

`void`

***

### isOpen()

> `private` **isOpen**(): `boolean`

Defined in: [relay/connection.ts:272](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L272)

#### Returns

`boolean`

***

### setState()

> `private` **setState**(`next`): `void`

Defined in: [relay/connection.ts:276](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L276)

#### Parameters

##### next

[`RelayState`](../type-aliases/RelayState.md)

#### Returns

`void`

***

### ensureConnecting()

> `private` **ensureConnecting**(): `void`

Defined in: [relay/connection.ts:284](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L284)

#### Returns

`void`

***

### openSocket()

> `private` **openSocket**(): `void`

Defined in: [relay/connection.ts:290](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L290)

#### Returns

`void`

***

### onSocketGone()

> `private` **onSocketGone**(): `void`

Defined in: [relay/connection.ts:350](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L350)

#### Returns

`void`

***

### handleFrame()

> `private` **handleFrame**(`data`): `void`

Defined in: [relay/connection.ts:378](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L378)

#### Parameters

##### data

`unknown`

#### Returns

`void`

***

### unsubscribe()

> `private` **unsubscribe**(`id`): `void`

Defined in: [relay/connection.ts:442](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L442)

#### Parameters

##### id

`string`

#### Returns

`void`

***

### enqueueOrSend()

> `private` **enqueueOrSend**(`data`, `eventId?`): `void`

Defined in: [relay/connection.ts:448](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L448)

#### Parameters

##### data

`string`

##### eventId?

`string`

#### Returns

`void`

***

### rawSend()

> `private` **rawSend**(`data`): `void`

Defined in: [relay/connection.ts:460](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L460)

#### Parameters

##### data

`string`

#### Returns

`void`

***

### failPublish()

> `private` **failPublish**(`id`, `error`): `void`

Defined in: [relay/connection.ts:468](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L468)

#### Parameters

##### id

`string`

##### error

`Error`

#### Returns

`void`

***

### rejectAllPending()

> `private` **rejectAllPending**(`error`): `void`

Defined in: [relay/connection.ts:478](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L478)

#### Parameters

##### error

`Error`

#### Returns

`void`

***

### rejectWaiters()

> `private` **rejectWaiters**(`error`): `void`

Defined in: [relay/connection.ts:482](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L482)

#### Parameters

##### error

`Error`

#### Returns

`void`

***

### armWatchdog()

> `private` **armWatchdog**(): `void`

Defined in: [relay/connection.ts:487](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L487)

#### Returns

`void`

***

### clearWatchdog()

> `private` **clearWatchdog**(): `void`

Defined in: [relay/connection.ts:499](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L499)

#### Returns

`void`

***

### clearConnectTimer()

> `private` **clearConnectTimer**(): `void`

Defined in: [relay/connection.ts:504](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L504)

#### Returns

`void`

***

### clearTimers()

> `private` **clearTimers**(): `void`

Defined in: [relay/connection.ts:509](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L509)

#### Returns

`void`

***

### dropSocket()

> `private` **dropSocket**(): `void`

Defined in: [relay/connection.ts:516](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/connection.ts#L516)

#### Returns

`void`

***

### on()

> **on**\<`K`\>(`event`, `fn`): () => `void`

Defined in: [relay/emitter.ts:13](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/emitter.ts#L13)

Add a listener. Returns a function that removes it.

#### Type Parameters

##### K

`K` *extends* keyof [`RelayConnectionEvents`](../type-aliases/RelayConnectionEvents.md)

#### Parameters

##### event

`K`

##### fn

[`RelayConnectionEvents`](../type-aliases/RelayConnectionEvents.md)\[`K`\]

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

`K` *extends* keyof [`RelayConnectionEvents`](../type-aliases/RelayConnectionEvents.md)

#### Parameters

##### event

`K`

##### args

...`Parameters`\<[`RelayConnectionEvents`](../type-aliases/RelayConnectionEvents.md)\[`K`\]\>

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
