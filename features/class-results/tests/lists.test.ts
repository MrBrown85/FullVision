import { expect, it } from 'vitest';
import { listsShown } from '../model/lists.ts';
import { ids, madeStudent } from './made.ts';

const everyone = [madeStudent('a', 'Ada'), madeStudent('b', 'Ben')];
const [a, b] = everyone.map(({ id }) => id);
const below = [{ studentId: b ?? '', isMissing: true, text: '1.5', level: 1, name: 'Emerging' }] as Parameters<
  typeof listsShown
>[2];
const said = (lists: ReturnType<typeof listsShown>) =>
  lists.map(({ title, students }) => [
    title,
    ...students.map(({ student, score }) => `${student.name} ${score}`.trim()),
  ]);

it('lists those below Proficient, then those with the work missing (F1 F4)', () => {
  const lists = listsShown(everyone, null, below, ids('a'));
  expect(said(lists)).toEqual([
    ['Below Proficient', 'Ben 1.5'],
    ['Missing', 'Ada'],
  ]);
  expect(lists[0]).toMatchObject({ first: 6, showAll: 'Show All 1' });
});

it('gives way to the students picked in a chart, and leaves out an empty list (D3)', () => {
  const pick = { key: 'band:8', title: '1 student scored 8', students: a ? [a] : [] };
  expect(said(listsShown(everyone, pick, below, []))).toEqual([['1 student scored 8', 'Ada']]);
});
