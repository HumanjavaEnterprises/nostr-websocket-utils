# TODO — nostr-websocket-utils

## Before publishing 0.6.0

- [ ] `./browser` export: ship an ES-module build at that path, or keep it script-tag only (documented in README).
- [ ] Let a root-entry import of the relay client tree-shake the crypto helpers.
- [ ] Start reconnect when the socket begins closing (or after a short timeout) instead of waiting for the close handshake.
- [ ] Check subscribe against relay.damus.io from another network.
