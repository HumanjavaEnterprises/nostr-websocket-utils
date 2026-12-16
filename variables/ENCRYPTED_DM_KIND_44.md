[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / ENCRYPTED\_DM\_KIND\_44

# ~~Variable: ENCRYPTED\_DM\_KIND\_44~~

> `const` **ENCRYPTED\_DM\_KIND\_44**: `44` = `44`

Defined in: [nips/nip-44.ts:22](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/nips/nip-44.ts#L22)

## Deprecated

Kind 44 is NOT a direct-message kind in any NIP. NIP-44 is a
payload format, not a kind. Private DMs are NIP-17: a kind 14 chat message
sealed (kind 13) and gift-wrapped (kind 1059); use nostr-crypto-utils' `nip17`
for that. Kept only so existing imports keep compiling; pass an explicit
`kind` to `createEncryptedDM44`.
