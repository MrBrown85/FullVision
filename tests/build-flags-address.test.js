/**
 * A build flag can be turned on from the address (?fv-build=name), so a phone
 * with no developer tools can try unfinished work (shared/build-flags.js).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SRC = readFileSync(resolve(__dirname, '../shared/build-flags.js'), 'utf-8');

function run(search) {
  const store = new Map();
  const win = {};
  const localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  };
  new Function('window', 'localStorage', 'location', SRC)(win, localStorage, { search });
  return { flags: win.BuildFlags, store };
}

describe('build flags from the address', () => {
  let plain;
  beforeEach(() => {
    plain = run('');
  });

  it('the new flags are off until asked for', () => {
    expect(plain.flags.on('recordings')).toBe(false);
    expect(plain.flags.on('workTogether')).toBe(false);
    expect(plain.flags.on('writingMarks')).toBe(false);
  });

  it('?fv-build= turns the named flags on for this browser', () => {
    const { flags, store } = run('?fv-build=recordings,writingMarks');
    expect(flags.on('recordings')).toBe(true);
    expect(flags.on('writingMarks')).toBe(true);
    expect(flags.on('workTogether')).toBe(false);
    expect(store.get('fv-build-recordings')).toBe('1');
  });

  it('an unknown name is not kept', () => {
    const { flags, store } = run('?fv-build=nope');
    expect(flags.on('nope')).toBe(false);
    expect(store.size).toBe(0);
  });

  it('?fv-build-off= clears it', () => {
    const { store } = run('?fv-build-off=recordings');
    store.set('fv-build-recordings', '1');
    const again = run('?fv-build-off=recordings');
    expect(again.flags.on('recordings')).toBe(false);
  });
});
