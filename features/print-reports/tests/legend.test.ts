import { expect, it } from 'vitest';
import { legend } from '../model/legend.ts';
import { madeCard } from './made.ts';

it('has the four levels, and none for a Letter class', () => {
  expect(legend(madeCard()).map(({ level, key }) => `${level}: ${key}`)).toEqual([
    'Emerging: Initial',
    'Developing: Partial',
    'Proficient: Complete',
    'Extending: Sophisticated',
  ]);
  expect(legend(madeCard({ gradingStyle: 'letter' }))).toEqual([]);
});
