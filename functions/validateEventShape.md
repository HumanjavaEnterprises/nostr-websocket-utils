[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / validateEventShape

# Function: validateEventShape()

> **validateEventShape**(`event`): `NostrEventValidationResult`

Defined in: [nips/nip-01.ts:167](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/nips/nip-01.ts#L167)

Validates the SHAPE of a Nostr event according to NIP-01. It does NOT verify
the id hash or the signature; use `verifyEvent` for that.
Uses own-property checks and strict type checks (never truthiness) so valid
kind:0, empty-content and created_at:0 events pass, enforces lowercase hex
on id/pubkey/sig, and requires every tag element to be a string.

## Parameters

### event

`unknown`

## Returns

`NostrEventValidationResult`
