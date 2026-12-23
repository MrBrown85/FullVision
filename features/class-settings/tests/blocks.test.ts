import { expect, it } from 'vitest';
import { BLOCKS, blockChosen, otherBlock } from '../model/blocks.ts';

it('offers None, A to E and X, and keeps any other block for the box beside them (O8, O9)', () => {
  expect(BLOCKS.map(({ name }) => name)).toEqual(['None', 'A', 'B', 'C', 'D', 'E', 'X']);
  expect(['', 'A', 'F', 'Lunch club'].map(otherBlock)).toEqual(['', '', 'F', 'Lunch club']);
});

it('lets the choice go while something is typed beside it, and gives it back when that is emptied (O9)', () => {
  const isOn = (block: string, typed: string) => BLOCKS.find(({ id }) => id === blockChosen(block, typed))?.name;
  expect([isOn('A', ''), isOn('A', 'Lu'), isOn('A', ' '), isOn('Lunch club', '')]).toEqual([
    'A',
    undefined,
    'A',
    'None',
  ]);
});
