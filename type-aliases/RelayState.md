[**nostr-websocket-utils v0.6.0**](../README.md)

***

[nostr-websocket-utils](../globals.md) / RelayState

# Type Alias: RelayState

> **RelayState** = `"idle"` \| `"connecting"` \| `"open"` \| `"reconnecting"` \| `"paused"` \| `"failed"` \| `"closed"`

Defined in: [relay/types.ts:32](https://github.com/HumanjavaEnterprises/nostr-websocket-utils/blob/main/src/relay/types.ts#L32)

Connection state of one relay.
- `idle`: created, not connected yet
- `connecting` / `reconnecting`: a socket is opening, or a retry is scheduled
- `open`: ready; subscriptions are active
- `paused`: closed on purpose by `pause()`; subscriptions and queue kept
- `failed`: reconnect attempts exhausted; call `connect()` to try again
- `closed`: terminal, after `close()`
