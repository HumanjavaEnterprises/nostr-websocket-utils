[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / validateEvent

# ~~Function: validateEvent()~~

> **validateEvent**(`event`): `NostrEventValidationResult`

Defined in: [nips/nip-01.ts:237](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/nips/nip-01.ts#L237)

## Parameters

### event

`unknown`

## Returns

`NostrEventValidationResult`

## Deprecated

Shape-only check; the name suggested full validation. Use
`validateEventShape` (same behaviour) or `verifyEvent` (shape + id + sig).
