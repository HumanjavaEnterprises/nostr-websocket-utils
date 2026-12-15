import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';

const result = await build({
  entryPoints: ['src/browser.ts'],
  bundle: true,
  minify: true,
  sourcemap: false,
  format: 'iife',
  globalName: 'NostrWebSocketUtils',
  outfile: 'dist/browser/nostr-websocket-utils.min.js',
  target: ['es2020'],
  platform: 'browser',
  define: {
    'process.env.NODE_ENV': '"production"',
    global: 'globalThis',
  },
  metafile: true,
});

if (process.env.METAFILE_OUT) {
  mkdirSync(new URL('.', `file://${process.env.METAFILE_OUT}`), { recursive: true });
  writeFileSync(process.env.METAFILE_OUT, JSON.stringify(result.metafile));
}

const output = Object.entries(result.metafile.outputs)
  .filter(([k]) => k.endsWith('.js'))
  .map(([k, v]) => `${k}: ${(v.bytes / 1024).toFixed(1)}KB`);
console.log('Browser bundle built:', output.join(', '));
