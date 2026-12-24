import { expect, it } from 'vitest';
import { isWorthKeeping, listeningKeyDoes, nextLoop, speedBy } from '../model/listening.ts';

it('has the recording’s keys, and leaves the Grader and a box their own (J17 J19)', () => {
  const does = (key: string, held = {}, at = {}, code = '') =>
    listeningKeyDoes(
      { key, code },
      { hasShift: false, hasOther: false, ...held },
      { isTyping: false, isOnButton: false, ...at },
    );
  expect([' ', ',', '.', 'c', 'L', '[', ']', '?'].map(key => does(key))).toEqual([
    'play',
    'back',
    'forward',
    'comment',
    'loop',
    'slower',
    'faster',
    'keys',
  ]);
  expect(does('#', { hasShift: true }, {}, 'Digit3')).toEqual({ part: 3 });
  for (const own of ['1', '4', '+', '-', 'm', 'h', 'Escape', 'ArrowLeft']) expect(does(own), own).toBe(null);
  expect(does(' ', {}, { isOnButton: true })).toBe(null);
  expect(does('c', {}, { isTyping: true })).toBe(null);
  expect(does('c', { hasOther: true })).toBe(null);
});

it('loops from here, to here, then not, and never over half a second (J18)', () => {
  const from = nextLoop(null, 4000);
  expect(from).toEqual({ from: 4000, to: null });
  expect(nextLoop(from, 4400)).toEqual({ from: 4400, to: null });
  const loop = nextLoop(from, 9000);
  expect(loop).toEqual({ from: 4000, to: 9000 });
  expect(nextLoop(loop, 9500)).toBe(null);
});

it('starts over once it was played to the end (J9), and steps the speed (J12)', () => {
  expect([isWorthKeeping(1000, 60_000), isWorthKeeping(30_000, 60_000), isWorthKeeping(59_000, 60_000)]).toEqual([
    false,
    true,
    false,
  ]);
  expect([speedBy(1, 1), speedBy(2, 1), speedBy(1, -1)]).toEqual([1.5, 2, 1]);
});
