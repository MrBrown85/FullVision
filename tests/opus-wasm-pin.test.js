/**
 * The libopus WebAssembly (vendor/opus/, slice A12) is the file its README records: built by
 * scripts/build-opus-wasm.sh from the pinned Xiph release, with the SHA-256 written there, so a changed binary
 * cannot slip in without its record changing too.
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const read = rel => readFileSync(new URL('../' + rel, import.meta.url));

describe('vendor/opus/opus.wasm', () => {
  it('has the SHA-256 its README records', () => {
    const readme = read('vendor/opus/README.md').toString('utf-8');
    const m = /SHA-256 of `opus\.wasm` as committed: `([0-9a-f]{64})`/.exec(readme);
    expect(m).not.toBeNull();
    expect(createHash('sha256').update(read('vendor/opus/opus.wasm')).digest('hex')).toBe(m[1]);
  });

  it('imports one empty stub, and exports what the glue calls', () => {
    const mod = new WebAssembly.Module(read('vendor/opus/opus.wasm'));
    expect(WebAssembly.Module.imports(mod).map(i => i.module + '.' + i.name)).toEqual([
      'env.emscripten_notify_memory_growth',
    ]);
    const names = WebAssembly.Module.exports(mod).map(e => e.name);
    for (const n of [
      'memory',
      '_initialize',
      'malloc',
      'free',
      'opus_encoder_get_size',
      'opus_encoder_init',
      'opus_encode',
      'opus_encoder_ctl_set',
      'opus_encoder_ctl_get',
      'opus_decoder_get_size',
      'opus_decoder_init',
      'opus_decode',
    ])
      expect(names).toContain(n);
  });

  it('is built by the script in the repository, from the pinned Xiph release and Emscripten', () => {
    const script = read('scripts/build-opus-wasm.sh').toString('utf-8');
    expect(script).toMatch(/OPUS_VERSION=1\.5\.2/);
    expect(script).toMatch(/OPUS_SHA256=65c1d2f78b9f2fb20082c38cbe47c951ad5839345876e46941612ee87f9a7ce1/);
    expect(script).toMatch(/EMSDK_VERSION=4\.0\.15/);
  });
});
