# TODO — nostr-websocket-utils

## Before publishing 0.6.0

- [ ] Let a root-entry import of the relay client tree-shake the crypto helpers (workaround: the `./relay` subpath).
- [ ] Start reconnect when the socket begins closing (or after a short timeout) instead of waiting for the close handshake.
- [ ] Check subscribe against relay.damus.io from another network.
