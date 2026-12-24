import { expect, it } from 'vitest';
import {
  addHeading,
  firstWords,
  moveHeading,
  pasteStatements,
  removeHeading,
  runsOf,
  savedWords,
  stepStatement,
} from '../model/wording.ts';

const KEY = 'student-reflection-learning';
const words = firstWords(KEY);
const shapeOf = ({ items }: typeof words) => runsOf(items).map(({ from, to, heading }) => `${heading} ${to - from}`);

it('FullVision’s own words are saved as none, and a blank instruction prints them (W13 W20)', () => {
  expect(savedWords(KEY, words)).toBeNull();
  expect(savedWords(KEY, { ...words, intro: ' ' })).toBeNull();
  expect(savedWords(KEY, { ...words, open: [...words.open, '  '] })).toBeNull();
});

it('statements keep a heading as they and it are moved (W6 W8 W25)', () => {
  expect(shapeOf(words)).toEqual(['Learning Dispositions 4', 'Relational & Identity 5']);
  expect(shapeOf(stepStatement(words, 3, 1))).toEqual(['Learning Dispositions 3', 'Relational & Identity 6']);
  expect(shapeOf(moveHeading(words, 4, 0))).toEqual(['Relational & Identity 5', 'Learning Dispositions 4']);
  expect(shapeOf(removeHeading(words, 0))).toEqual(['Relational & Identity 9']);
  expect(shapeOf(addHeading(words, 9))).toEqual([...shapeOf(words), 'New Heading 1']);
});

it('pasted lines are a statement each, with the line under it (W4)', () => {
  const pasted = pasteStatements(words, 0, 'Learning Dispositions', 'Focus – I listen\nEffort');
  expect(pasted.items.slice(1, 3)).toEqual([
    { label: 'Focus', prompt: 'I listen', group: 'Learning Dispositions' },
    { label: 'Effort', prompt: '', group: 'Learning Dispositions' },
  ]);
});
