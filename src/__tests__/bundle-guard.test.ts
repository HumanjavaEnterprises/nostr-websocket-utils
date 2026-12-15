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

describe.each(['src/browser.ts', 'src/index.ts'])('bundle guard: %s', (entry) => {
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
