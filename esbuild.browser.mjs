// Bundled ESM build of the browser entry, for CDN use without a bundler:
//   import { NostrWSClient } from 'https://cdn.jsdelivr.net/npm/nostr-websocket-utils@0.6.0/dist/browser/nostr-websocket-utils.min.js';
// Bundler users get the unbundled ESM `dist/browser.js` via the `browser` export condition.
import { build } from 'esbuild';

await build({
  entryPoints: ['src/browser.ts'],
  bundle: true,
  minify: true,
  sourcemap: false,
  format: 'esm',
  outfile: 'dist/browser/nostr-websocket-utils.min.js',
  target: ['es2020'],
  platform: 'browser',
  logLevel: 'warning',
});
