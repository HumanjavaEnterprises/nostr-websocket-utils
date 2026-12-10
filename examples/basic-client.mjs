/**
 * Basic client example: subscribe to recent text notes on a relay.
 *   node examples/basic-client.mjs wss://relay.example.com
 */
import { NostrWSClient, createReqMessage, createCloseMessage } from 'nostr-websocket-utils';

const relayUrl = process.argv[2] ?? 'wss://relay.damus.io';

const client = new NostrWSClient(relayUrl, {
  retryAttempts: 3,
  onMessage: (msg) => {
    if (msg[0] === 'EVENT') console.log('note:', msg[2].content.slice(0, 80));
    if (msg[0] === 'EOSE') {
      console.log('end of stored events');
      client.sendMessage(createCloseMessage('notes')).then(() => client.disconnect());
    }
  },
  onError: (err) => console.error('relay error:', err.message),
});

await client.connect();
await client.sendMessage(createReqMessage('notes', [{ kinds: [1], limit: 5 }]));
