/**
 * The vendored libopus (vendor/opus/, slice A12) is the file its README names: its SHA-256 here must equal the one
 * written there, so a changed binary cannot slip in without its record changing too.
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const read = rel => readFileSync(new URL('../' + rel, import.meta.url));

describe('vendor/opus/opus.wasm', () => {
  it('has the SHA-256 its README records', () => {
    const readme = read('vendor/opus/README.md').toString('utf-8');
    const m = /SHA-256 of `opus\.wasm`[^`]*`([0-9a-f]{64})`/.exec(readme);
    expect(m).not.toBeNull();
    expect(createHash('sha256').update(read('vendor/opus/opus.wasm')).digest('hex')).toBe(m[1]);
  });

  it('imports only the five empty stubs the glue gives it', () => {
    const mod = new WebAssembly.Module(read('vendor/opus/opus.wasm'));
    expect(
      WebAssembly.Module.imports(mod)
        .map(i => i.module + '.' + i.name)
        .sort(),
    ).toEqual([
      'env.emscripten_notify_memory_growth',
      'wasi_snapshot_preview1.fd_close',
      'wasi_snapshot_preview1.fd_seek',
      'wasi_snapshot_preview1.fd_write',
      'wasi_snapshot_preview1.proc_exit',
    ]);
  });
});
