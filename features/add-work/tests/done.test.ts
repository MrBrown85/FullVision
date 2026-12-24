import { expect, it, vi } from 'vitest';
import { readDone, scanOrder } from '../model/done.ts';
import { fileReadFor, NO_FILES } from '../model/pile.ts';
import type { Run } from '../model/run.ts';
import { NOT_RUN } from '../model/run.ts';
import { ash, file, maple, PLACES, river, STUDENTS, work } from './made.ts';

vi.mock('../../../data-api/addWork.ts', async () => (await import('./adding.ts')).door());
vi.mock('../../../data-api/sendWork.ts', () => ({ readUpload: vi.fn() }));

const added = (studentId: typeof maple, scanPlace = 0) => ({ studentId, forId: null, scanPlace });
const run: Run = { ...NOT_RUN, hasRun: true, added: [added(maple, 7), added(ash), added(river, 3)] };

it('grades in the scan’s order, then those added from files (S6 S7)', () => {
  expect(scanOrder({ pile: NO_FILES, run }, STUDENTS)).toEqual([river, maple, ash]);
  expect(scanOrder({ pile: NO_FILES, run: { ...run, added: [added(ash)] } }, STUDENTS)).toEqual([]);
});

it('is done only with nothing left on the page, and lists who is still Not In (S1 S2 S4)', () => {
  const listed = STUDENTS.map(each => (each.studentId === ash ? each : { ...each, work: work() }));
  const one = { ...run, added: [added(maple)] };
  const done = readDone({ pile: NO_FILES, run: one }, listed, PLACES);
  expect(done).toMatchObject({ title: 'Added Work for 1 Student', stillTitle: 'Still Not In (1)', grade: [] });
  expect(done?.still.map(({ studentId }) => studentId)).toEqual([ash]);
  expect(readDone({ pile: fileReadFor(NO_FILES, file('a'), ash), run: one }, listed, PLACES)).toBeNull();
  expect(readDone({ pile: NO_FILES, run: { ...one, leftAlone: [ash] } }, listed, PLACES)?.still).toEqual([]);
});

it('gives the buttons back, and says why, when On Paper couldn’t be saved (S5)', () => {
  const listed = STUDENTS.map(each => (each.studentId === ash ? each : { ...each, work: work() }));
  const one = { ...run, added: [added(maple)] };
  const paperOf = (more: Partial<Run>) => {
    const done = readDone({ pile: NO_FILES, run: { ...one, ...more } }, listed, PLACES);
    return [done?.still[0]?.paper, done?.lines.length];
  };
  const [none, plain] = paperOf({});
  expect(paperOf({ paperNow: [{ studentId: ash, isSaved: false }] })).toEqual(['saving', plain]);
  expect(paperOf({ isPaperLost: true })).toEqual([none, Number(plain) + 1]);
});
