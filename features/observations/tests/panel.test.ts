// What the Filter panel lists, on the web and on the Mac.
import { expect, it } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import { noteLists } from '../model/panel.ts';
import { collaboration, resilience, respect } from './made.ts';

const TERM = { number: 1, name: 'Term 1', starts: '2026-09-08', ends: '2026-11-13' };
const door = {
  readTags: () => [
    { name: 'Learning dispositions', tags: [resilience, respect] },
    { name: 'Relational and identity', tags: [collaboration] },
  ],
  readTerms: () => [TERM],
};
const lists = (typed = '', more: Partial<typeof door> = {}) => noteLists(toClassId('sci'), typed, { ...door, ...more });

it('gives every line with its name, as plain values (D13 D14 D15 D16)', () => {
  expect(lists().tags.map(({ name }) => name)).toEqual(['Learning Dispositions', 'Relational and Identity']);
  expect(lists().types.map(({ name }) => name)).toEqual(['Strength', 'Growth', 'Concern', 'Note']);
  expect(lists().contexts[0]).toEqual({ id: 'whole-class', name: 'Whole Class' });
  expect(JSON.parse(JSON.stringify(lists()))).toEqual(lists());
});

it('looks for what is typed in the tags alone, and drops a heading with none (D13)', () => {
  expect(lists('RESP').tags).toEqual([{ name: 'Learning Dispositions', tags: [respect] }]);
  expect(lists('zzz')).toEqual({ ...lists(), tags: [] });
});

it('offers This Term only in a class with terms (D18)', () => {
  expect(lists().dates.map(({ name }) => name)).toEqual(['This Week', 'This Term', 'Custom Dates']);
  expect(lists('', { readTerms: () => [] }).dates.map(({ name }) => name)).toEqual(['This Week', 'Custom Dates']);
});
