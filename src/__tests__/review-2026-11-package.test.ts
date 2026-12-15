/**
 * Regression tests for the 2026-11-10 review (transport.md W1, W9, W10):
 * the browser entry must run with only a platform WebSocket (no `ws`, no
 * `process`), and the package manifest must ship a sane, minimal tarball.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import { build } from 'esbuild';
import WebSocket from 'ws';
import { startRelayStub, signEvent, randomKey, waitFor, type RelayStub } from './helpers/relay-stub.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));

let relay: RelayStub | null = null;
afterEach(async () => {
  await relay?.close();
  relay = null;
});

describe('W1: browser entry', () => {
  it('bundles for the browser without ws, pino or Node built-ins', async () => {
    const result = await build({
      entryPoints: [path.join(root, 'src/browser.ts')],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'browser',
      metafile: true,
      logLevel: 'silent',
    });
    const inputs = Object.keys(result.metafile!.inputs);
    expect(inputs.filter(i => /node_modules\/(ws|pino|uuid)\//.test(i))).toEqual([]);
    const code = result.outputFiles[0].text;
    expect(code).not.toMatch(/\bprocess\.env\b/);
  });

  it('runs in a sandbox with a native-style WebSocket and no process', async () => {
    const sk = randomKey();
    const good = signEvent(sk, { content: 'from relay' });
    relay = await startRelayStub(ws =>
      ws.on('message', () => {
        ws.send(JSON.stringify(['EVENT', 's', { ...good, content: 'forged' }]));
        ws.send(JSON.stringify(['EVENT', 's', good]));
      })
    );

    const result = await build({
      entryPoints: [path.join(root, 'src/browser.ts')],
      bundle: true,
      write: false,
      format: 'iife',
      globalName: 'NWU',
      platform: 'browser',
      logLevel: 'silent',
    });
    const sandbox: Record<string, unknown> = {
      WebSocket, // WHATWG-compatible constructor standing in for the browser global
      setTimeout,
      clearTimeout,
      URL,
      TextEncoder,
      TextDecoder,
      console: { debug() {}, info() {}, warn() {}, error() {}, log() {} },
      crypto: globalThis.crypto,
    };
    vm.createContext(sandbox);
    expect(vm.runInContext('typeof process', sandbox)).toBe('undefined');
    vm.runInContext(result.outputFiles[0].text, sandbox);

    const NWU = sandbox.NWU as {
      NostrWSClient: new (url: string, o: object) => {
        connect(): Promise<void>;
        sendMessage(m: unknown[]): Promise<void>;
        disconnect(): Promise<void>;
        getConnectionState(): string;
      };
    };
    const got: unknown[] = [];
    const client = new NWU.NostrWSClient(relay.url, { onMessage: (m: unknown) => got.push(m) });
    await client.connect();
    expect(client.getConnectionState()).toBe('CONNECTED');
    await client.sendMessage(['REQ', 's', { kinds: [1] }]);
    await waitFor(() => got.length === 1);
    expect((got[0] as [string, string, { content: string }])[2].content).toBe('from relay');
    await client.disconnect();
  });

  it('offers an ESM browser condition first in exports', () => {
    const dot = pkg.exports['.'];
    expect(Object.keys(dot)[0]).toBe('browser');
    expect(dot.browser.default).toBe('./dist/browser.js');
    expect(pkg.exports['./browser'].default).toBe('./dist/browser.js');
  });
});

describe('W9/W10: manifest hygiene', () => {
  it('declares engines and drops uuid / pino / @types from runtime deps', () => {
    expect(pkg.engines?.node).toBe('>=22.12.0');
    const deps = Object.keys(pkg.dependencies ?? {});
    expect(deps).not.toContain('uuid');
    expect(deps).not.toContain('pino');
    expect(deps.filter((d: string) => d.startsWith('@types/'))).toEqual([]);
    expect(pkg.dependencies['nostr-crypto-utils']).toBe('^0.10.0');
  });

  it('ships no source maps, mocks, tests, build reports or examples', () => {
    expect(pkg.files).toContain('!dist/**/*.map');
    expect(pkg.files).toContain('!dist/**/__mocks__');
    expect(pkg.files.some((f: string) => f.startsWith('examples'))).toBe(false);
    const tsconfig = JSON.parse(readFileSync(path.join(root, 'tsconfig.json'), 'utf8'));
    expect(tsconfig.compilerOptions.sourceMap).toBe(false);
    expect(tsconfig.compilerOptions.declarationMap).toBe(false);
    expect(tsconfig.exclude).toContain('src/__mocks__');
  });
});
