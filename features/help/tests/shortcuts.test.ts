// How a shortcut's keys are named (docs/plans/settings-parity.md, G7). What each key does is tested on its page.
import { expect, test } from 'vitest';
import { keysOf } from '../model/shortcuts.ts';

test('⌘ on a Mac, Ctrl elsewhere, and + is a key too', () => {
  expect(keysOf('Mod+Shift+Z', true)).toEqual(['⌘', 'Shift', 'Z']);
  expect(keysOf('Mod+Z', false)).toEqual(['Ctrl', 'Z']);
  expect(keysOf('+', false)).toEqual(['+']);
});
