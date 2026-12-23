import { expect, it } from 'vitest';
import { toClassId, toRowId } from '../../../data-api/ids.ts';
import type { ResultsDoor } from '../model/shown.ts';
import { resultsAt } from '../model/shown.ts';
import { ids, madeStudent, madeWork } from './made.ts';

const [classId, none] = [toClassId('c1'), ids()];
const levels = [{ level: 2, name: 'Developing', students: ids('a', 'b') }];
const row = (name: string) => ({ id: toRowId(name), name, levels, average: { text: '2.0', level: 2 } });

/** A class of two, both with a 2 on the work. */
const door = (work: ReturnType<typeof madeWork> | null): ResultsDoor => ({
  readAssessment: () => work,
  readBelow: () =>
    ids('a').map(studentId => ({ studentId, isMissing: false, text: '2.0', level: 2, name: 'Developing' })),
  readBenchmark: () => ({ total: 2, windows: [], latest: null, moves: null }),
  readCategories: () => [],
  readClassFigure: () => ({ text: '2.0', level: 2, word: 'Developing', fill: 33 }),
  readCompletion: () => ({ complete: ids('a'), incomplete: none, unmarked: none, missing: ids('b'), excused: none }),
  readCourseShare: () => null,
  readFeedback: () => ({ written: 1, without: ids('b') }),
  readLevelCounts: () => levels,
  readObservationsOn: () => [],
  readResultRows: (_class, _work, by) => [row(by)],
  readScoreSpread: () => null,
  readSpan: () => null,
  readStanding: () => ({ scored: 2, total: 2, missing: ids('b'), excused: none, late: none }),
  readStudents: () => [madeStudent('a', 'Ada'), madeStudent('b', 'Ben')],
  readTrend: () => [],
});

const work = madeWork({});

it('shows work in levels as the web does: figures, the rubric, then whom to follow up with', () => {
  const shown = resultsAt(classId, work.id, null, null, [], door(work));
  expect(shown).toMatchObject({ title: 'Work', picked: null, look: { by: 'rubric' }, spread: null, completion: [] });
  expect(shown?.rows?.rows.map(({ name }) => name)).toEqual(['rubric']);
  expect(shown?.lists.map(({ title }) => title)).toEqual(['Below Proficient', 'Missing']);
  expect(shown?.names?.count).toBe('1 of 2');
});

it('lists what is picked in the chart that shows, and drops a pick the chart has no place for', () => {
  const by = { by: 'competency', chart: 'bars' } as const;
  const key = resultsAt(classId, work.id, by, null, [], door(work))?.rows?.rows[0]?.cells[0]?.key ?? '';
  expect(resultsAt(classId, work.id, by, key, [], door(work))?.lists[0]?.students).toHaveLength(2);
  expect(resultsAt(classId, work.id, null, key, [], door(work))?.picked).toBeNull();
});

it('gives each other kind of work what is true of it, and nothing once it is gone', () => {
  const done = resultsAt(classId, work.id, null, null, [], door(madeWork({ scoring: 'complete' })));
  expect(done).toMatchObject({ figures: [], rows: null, spread: null, completion: { length: 5 } });
  expect(done?.lists.map(({ title }) => title)).toEqual(['Missing or Excused']);
  expect([done?.standing, done?.names?.title]).toEqual([null, 'Complete']);
  const reading = resultsAt(classId, work.id, null, null, [], door(madeWork({ scoring: 'dibels' })));
  expect(reading).toMatchObject({ figures: { length: 2 }, reading: null, lists: [], trend: null });
  expect(resultsAt(classId, work.id, null, null, [], door(null))).toBeNull();
});
