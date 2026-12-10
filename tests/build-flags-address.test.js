/**
 * A build flag can be turned on from the address (?fv-build=name), so a phone
 * with no developer tools can try unfinished work (shared/build-flags.js).
 */
import { appSource } from './helpers/app-source.js';
import { describe, it, expect, beforeEach } from 'vitest';
import { resolve } from 'node:path';

const SRC = appSource(resolve(__dirname, '../shared/build-flags.js'));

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

  // The four, quizCreator2 since C2 (the Quiz card's escape hatch) and quizBlocks since H3 (Stage 3's): each on by
  // default, and a device can turn it off.
  const FOUR = ['recordings', 'workTogether', 'writingMarks', 'keepFile', 'quizCreator2', 'quizBlocks'];

  it('the four flags are on with nothing set', () => {
    for (const name of FOUR) expect(plain.flags.on(name)).toBe(true);
  });

  it('?fv-build= turns the named flags on for this browser, and clears an earlier off', () => {
    const { flags, store } = run('?fv-build=recordings,writingMarks');
    expect(flags.on('recordings')).toBe(true);
    expect(flags.on('writingMarks')).toBe(true);
    expect(store.get('fv-build-recordings')).toBe('1');
    const store2 = new Map([['fv-build-recordings', '0']]);
    const win = {};
    const ls = {
      getItem: k => (store2.has(k) ? store2.get(k) : null),
      setItem: (k, v) => store2.set(k, String(v)),
      removeItem: k => store2.delete(k),
    };
    new Function('window', 'localStorage', 'location', SRC)(win, ls, { search: '?fv-build=recordings' });
    expect(win.BuildFlags.on('recordings')).toBe(true);
  });

  it('?fv-build-off= turns one off on this device and leaves the others on', () => {
    const { flags, store } = run('?fv-build-off=recordings,keepFile');
    expect(flags.on('recordings')).toBe(false);
    expect(flags.on('keepFile')).toBe(false);
    expect(flags.on('workTogether')).toBe(true);
    expect(flags.on('writingMarks')).toBe(true);
    expect(store.get('fv-build-recordings')).toBe('0');
  });

  it("a device with 'fv-build-<name>' set to '0' has that flag off, and '1' or nothing leaves it on", () => {
    for (const name of FOUR) {
      for (const [kept, want] of [
        ['0', false],
        ['1', true],
        [null, true],
      ]) {
        const win = {};
        const ls = { getItem: () => kept, setItem() {}, removeItem() {} };
        new Function('window', 'localStorage', 'location', SRC)(win, ls, { search: '' });
        expect(win.BuildFlags.on(name)).toBe(want);
      }
    }
  });

  it('a flag that is on for everyone ignores the device, as before', () => {
    const win = {};
    const ls = { getItem: () => '0', setItem() {}, removeItem() {} };
    new Function('window', 'localStorage', 'location', SRC)(win, ls, { search: '' });
    expect(win.BuildFlags.on('studentWriting')).toBe(true);
    expect(win.BuildFlags.on('dashRow')).toBe(true);
  });

  it('with storage blocked the four stay on', () => {
    const win = {};
    const ls = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('blocked');
      },
      removeItem() {
        throw new Error('blocked');
      },
    };
    new Function('window', 'localStorage', 'location', SRC)(win, ls, { search: '?fv-build-off=recordings' });
    for (const name of FOUR) expect(win.BuildFlags.on(name)).toBe(true);
  });

  it('an unknown name is not kept', () => {
    const { flags, store } = run('?fv-build=nope');
    expect(flags.on('nope')).toBe(false);
    expect(store.size).toBe(0);
  });
});
