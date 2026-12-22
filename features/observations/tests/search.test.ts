import { expect, it } from 'vitest';
import { folded, found } from '../model/search.ts';

const line = (seek: string) => ({ seek });
const groups = [
  { name: 'Core competencies', lines: [line('Creative Thinking'), line('Social Responsibility')] },
  { name: 'Custom tags', lines: [line('Élan')] },
];

it('leaves out capitals, accents and marks', () => {
  expect(folded('Zoë St. Pierre')).toBe('zoestpierre');
});

it('finds what was typed anywhere in a line, and drops a group with nothing left', () => {
  expect(found(groups, '')).toBe(groups);
  expect(found(groups, 'THINK')).toEqual([{ name: 'Core competencies', lines: [line('Creative Thinking')] }]);
  expect(found(groups, 'elan')).toEqual([groups[1]]);
  expect(found(groups, 'zebra')).toEqual([]);
});
