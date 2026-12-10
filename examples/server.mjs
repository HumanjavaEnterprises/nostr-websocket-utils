/**
 * Server example: a toy relay that answers every REQ with EOSE.
 *   node examples/server.mjs
 */
import { createServer } from 'nostr-websocket-utils';

const server = createServer({
  port: 8080,
  host: '127.0.0.1',
  onMessage: (msg, socket) => {
    if (msg[0] === 'REQ') socket.send(JSON.stringify(['EOSE', msg[1]]));
    if (msg[0] === 'EVENT') socket.send(JSON.stringify(['OK', msg[1]?.id ?? '', false, 'blocked: toy relay']));
  },
  onConnection: async (socket) => {
    socket.send(JSON.stringify(['NOTICE', 'welcome']));
  },
});

console.log('listening on ws://127.0.0.1:8080 (Ctrl+C to stop)');
process.on('SIGINT', () => {
  server.stop();
  process.exit(0);
});
