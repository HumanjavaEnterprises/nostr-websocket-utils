/**
 * The browser / phone path must not pull in Node: no `ws`, `pino`, Node
 * built-ins, `process` or `Buffer`. Bundles both entry points for the browser
 * platform and inspects what went in.
 */
import { describe, it, expect } from 'vitest';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const FORBIDDEN_INPUT = /(^|\/)node_modules\/(ws|pino|uuid)\/|^(node:)?(events|http|https|crypto|net|tls|stream|buffer|os|fs|path)$/;

describe.each(['src/browser.ts', 'src/index.ts', 'src/relay/index.ts'])('bundle guard: %s', (entry) => {
  it('bundles for the browser without Node modules or globals', async () => {
    const result = await build({
      absWorkingDir: root,
      entryPoints: [entry],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'browser',
      target: ['es2020'],
      metafile: true,
      logLevel: 'silent'
    });
    const inputs = Object.keys(result.metafile.inputs);
    expect(inputs.filter((i) => FORBIDDEN_INPUT.test(i))).toEqual([]);

    const code = result.outputFiles[0].text;
    expect(code).not.toMatch(/\bprocess\.(env|nextTick|versions)/);
    expect(code).not.toMatch(/\bBuffer\.(from|alloc|isBuffer)/);
  });
});

describe('relay subpath', () => {
  it('stays lean: no crypto helpers, under 20 KB minified', async () => {
    const result = await build({
      absWorkingDir: root,
      entryPoints: ['src/relay/index.ts'],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'browser',
      target: ['es2020'],
      minify: true,
      metafile: true,
      logLevel: 'silent'
    });
    const inputs = Object.keys(result.metafile.inputs);
    expect(inputs.filter((i) => /nostr-crypto-utils|@noble|\/crypto\//.test(i))).toEqual([]);
    expect(result.outputFiles[0].contents.length).toBeLessThan(20 * 1024);
  });
});

describe('browser entry as a module', () => {
  it('exposes named exports when imported', async () => {
    const mod = await import('../browser.js');
    expect(typeof mod.RelayConnection).toBe('function');
    expect(typeof mod.RelayPool).toBe('function');
  });
});
