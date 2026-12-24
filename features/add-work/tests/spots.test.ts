import { beforeEach, expect, it, vi } from 'vitest';
import { fileReadFor, NO_FILES } from '../model/pile.ts';
import type { Run } from '../model/run.ts';
import { NOT_RUN } from '../model/run.ts';
import { spotsOf } from '../model/spots.ts';
import { noticed } from '../model/where.ts';
import { inNow } from './adding.ts';
import { CLASS, file, LAB, maple, PLACES, STUDENTS, work } from './made.ts';

vi.mock('../../../data-api/addWork.ts', async () => (await import('./adding.ts')).door());
vi.mock('../../../data-api/sendWork.ts', () => ({ readUpload: vi.fn() }));
beforeEach(() => inNow.clear());

it('waits until pages that didn’t fit do, then may go again', () => {
  inNow.set(maple, work({ photos: 26 }));
  const student = STUDENTS.flatMap(each =>
    each.studentId === maple ? { ...each, work: work({ photos: 26 }) } : [],
  )[0];
  if (!student) throw new Error('No such student.');
  const cell = { classId: CLASS, assessmentId: LAB, studentId: maple };
  const last = { cell, forId: null, shortName: 'Maple', fileIds: ['a'], hashes: [], scanPlace: 0, upload: '' };
  const run: Run = { ...NOT_RUN, tries: [{ ...last, refused: { why: 'too_many_pages', room: 4 } }] };
  const ready = (pages: number) => {
    const pile = noticed(PLACES, fileReadFor(NO_FILES, file('a', { pages }), maple));
    return spotsOf({ pile, run }, student)[0]?.isReady;
  };
  expect([ready(5), ready(4)]).toEqual([false, true]);
});
