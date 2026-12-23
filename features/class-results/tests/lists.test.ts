import { expect, it } from 'vitest';
import type { Benchmark } from '../../../data-api/benchmark.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import { followUps, listed, readingLists, undone } from '../model/lists.ts';
import { readingPicks } from '../model/picks.ts';
import { ids, madeStudent } from './made.ts';

const named = new Map(['Ada', 'Ben', 'Cy'].map(name => [toStudentId(name), madeStudent(name, name)]));
const said = (listings: Parameters<typeof listed>[0]) =>
  listed(listings, named).map(({ title, students }) => [
    title,
    ...students.map(({ student, score, status, move }) => [student.name, score || status || move?.to.name].join(' ')),
  ]);
const [ada, ben, cy] = [toStudentId('Ada'), toStudentId('Ben'), toStudentId('Cy')];
const below = [{ studentId: ben, isMissing: false, text: '1.5', level: 1, name: 'Emerging' }];

it('lists those below Proficient, then those with the work missing (F1 F4)', () => {
  const lists = followUps(null, below, [ada]);
  expect(said(lists)).toEqual([
    ['Below Proficient', 'Ben 1.5'],
    ['Missing', 'Ada missing'],
  ]);
  expect(listed(lists, named)[0]).toMatchObject({
    first: 6,
    showAll: 'Show All 1',
    observe: 'Record an Observation for This Student',
  });
});

it('gives way to the students picked in a chart, and leaves out an empty list and who has left (D3)', () => {
  const pick = { key: 'band:8', title: 'Scored 8', students: ids('Ada', 'gone') };
  expect(said(followUps(pick, below, []))).toEqual([['Scored 8', 'Ada ']]);
});

it('lists each way of not having done the work, and marks only the blanks (F7 F8)', () => {
  const lists = undone({ complete: [], incomplete: [ada], unmarked: [ben], missing: [], excused: [cy] });
  expect(said(lists)).toEqual([
    ['Incomplete', 'Ada '],
    ['Unmarked', 'Ben '],
    ['Missing or Excused', 'Cy excused'],
  ]);
  expect(listed(lists, named).map(({ hasMarking, observe }) => [hasMarking, observe])).toEqual([
    [false, 'Record an Observation'],
    [true, ''],
    [false, ''],
  ]);
});

it('lists the readers furthest behind, and those who moved down (G2 G4)', () => {
  const [low, core] = [
    { level: 1, name: 'Intensive' },
    { level: 3, name: 'Core' },
  ];
  const readers = [
    { studentId: ada, words: '60 words', correct: 60 },
    { studentId: ben, words: '40 words', correct: 40 },
  ];
  const levels = [{ ...low, readers }];
  const latest = { name: 'Middle of Year', tested: 2, words: '50', accuracy: '', levels };
  const moves = { up: 0, same: 1, down: [{ studentId: ada, from: core, to: low }] };
  const benchmark: Benchmark = { total: 3, windows: [latest], latest, moves };
  const down = ['Moved Down', 'Ada Intensive'];
  expect(said(readingLists(benchmark, null))).toEqual([['Intensive', 'Ben 40 words', 'Ada 60 words'], down]);
  const pick = readingPicks([latest])[0] ?? null;
  expect(said(readingLists(benchmark, pick))[0]).toEqual([
    'Intensive at Middle of Year',
    'Ada 60 words',
    'Ben 40 words',
  ]);
});
