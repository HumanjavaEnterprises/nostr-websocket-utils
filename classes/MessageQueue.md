[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / MessageQueue

# Class: MessageQueue

Defined in: [core/queue.ts:13](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/queue.ts#L13)

Message queue implementation for handling WebSocket messages

## Constructors

### Constructor

> **new MessageQueue**(`sender`, `options?`): `MessageQueue`

Defined in: [core/queue.ts:18](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/queue.ts#L18)

#### Parameters

##### sender

(`message`) => `Promise`\<`void`\>

##### options?

###### maxSize?

`number`

###### maxRetries?

`number`

###### retryDelay?

`number`

###### staleTimeout?

`number`

###### logger?

[`Logger`](../interfaces/Logger.md)

#### Returns

`MessageQueue`

## Properties

### queue

> `private` `readonly` **queue**: [`QueueItem`](../interfaces/QueueItem.md)[] = `[]`

Defined in: [core/queue.ts:14](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/queue.ts#L14)

***

### logger

> `private` `readonly` **logger**: [`Logger`](../interfaces/Logger.md)

Defined in: [core/queue.ts:15](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/queue.ts#L15)

***

### processing

> `private` **processing**: `boolean` = `false`

Defined in: [core/queue.ts:16](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/queue.ts#L16)

***

### sender

> `private` `readonly` **sender**: (`message`) => `Promise`\<`void`\>

Defined in: [core/queue.ts:19](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/queue.ts#L19)

#### Parameters

##### message

[`NostrWSMessage`](../type-aliases/NostrWSMessage.md)

#### Returns

`Promise`\<`void`\>

***

### options

> `private` `readonly` **options**: `object` = `{}`

Defined in: [core/queue.ts:20](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/queue.ts#L20)

#### maxSize?

> `optional` **maxSize?**: `number`

#### maxRetries?

> `optional` **maxRetries?**: `number`

#### retryDelay?

> `optional` **retryDelay?**: `number`

#### staleTimeout?

> `optional` **staleTimeout?**: `number`

#### logger?

> `optional` **logger?**: [`Logger`](../interfaces/Logger.md)

## Methods

### enqueue()

> **enqueue**(`message`): `Promise`\<`void`\>

Defined in: [core/queue.ts:34](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/queue.ts#L34)

Add a message to the queue

#### Parameters

##### message

[`NostrWSMessage`](../type-aliases/NostrWSMessage.md)

#### Returns

`Promise`\<`void`\>

***

### processQueue()

> `private` **processQueue**(): `Promise`\<`void`\>

Defined in: [core/queue.ts:71](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/queue.ts#L71)

Process messages in the queue

#### Returns

`Promise`\<`void`\>

***

### removeStale()

> `private` **removeStale**(): `void`

Defined in: [core/queue.ts:116](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/queue.ts#L116)

Drop messages older than `staleTimeout` (reverse iteration keeps indexes valid).

#### Returns

`void`

***

### getSize()

> **getSize**(): `number`

Defined in: [core/queue.ts:135](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/queue.ts#L135)

Get the current size of the queue

#### Returns

`number`

***

### clear()

> **clear**(): `void`

Defined in: [core/queue.ts:142](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/core/queue.ts#L142)

Clear all messages from the queue

#### Returns

`void`
