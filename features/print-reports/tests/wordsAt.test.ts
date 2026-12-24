import { expect, it } from 'vitest';
import { firstWords } from '../model/wording.ts';
import { dropPlace, movedTo, removeAt, stepAt, textAt, typedAt } from '../model/wordsAt.ts';

const say = (label: string, group: string) => ({ label, prompt: '', group });
const words = {
  ...firstWords('student-reflection-learning'),
  items: [say('A', 'One'), say('B', 'One'), say('C', 'Two')],
};
const items = (of: typeof words | ReturnType<typeof typedAt>) =>
  of.items.map(({ label, group }) => `${group}:${label}`);

it('types over the words clicked, and no others', () => {
  const typed = typedAt(words, { in: 'statement', i: 1 }, 'New');
  expect(textAt(typed, { in: 'statement', i: 1 })).toBe('New');
  expect(items(typed)).toEqual(['One:A', 'One:New', 'Two:C']);
  expect(items(typedAt(words, { in: 'heading', i: 2 }, ''))).toEqual(['One:A', 'One:B', 'One:C']);
});

it('drops a statement under the heading above it, or under the first one (W25)', () => {
  expect(dropPlace(words, { in: 'heading', i: 2 })).toEqual({ before: 2, group: 'One' });
  expect(dropPlace(words, { in: 'statement', i: 2 })).toEqual({ before: 2, group: 'Two' });
  expect(dropPlace(words, { in: 'heading', i: 0 })).toEqual({ before: 0, group: 'One' });
  expect(dropPlace(words, null)).toEqual({ before: 3, group: 'Two' });
});

it('finds a row again after it moves, and removes only it', () => {
  const at = { in: 'statement', i: 0 } as const;
  expect(movedTo(words, at, stepAt(words, at, 1))).toEqual({ in: 'statement', i: 1 });
  expect(items(removeAt(words, at))).toEqual(['One:B', 'Two:C']);
});
