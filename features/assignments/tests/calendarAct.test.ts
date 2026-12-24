import { beforeAll, expect, it } from 'vitest';
import { readAssignments } from '../../../data-api/classAssignments.ts';
import { dayOf } from '../../../data-api/dayNumbers.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { markNoSchool, markSchool, readNoSchool } from '../../../data-api/noSchool.ts';
import { undoChange } from '../../../data-api/undo.ts';
import { NOTHING_ASKED } from '../model/asked.ts';
import { readMonth } from '../model/calendar.ts';
import { pieceMoved } from '../model/calendarAct.ts';
import { openMade } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade();
});
const dueOf = () => readAssignments(classId).find(({ id }) => id === 'points')?.due;
const quiz = () => {
  const piece = readMonth(classId, '2026-10', NOTHING_ASKED).pieces.find(({ id }) => id === 'points');
  if (!piece) throw new Error('The quiz is not on the calendar.');
  return piece;
};
const [wed, thu] = [dayOf('2026-10-14') ?? 0, dayOf('2026-10-15') ?? 0];

it('gives a due date from the open end, and takes it back (Y10 Y20 Y21)', () => {
  const done = pieceMoved(classId, quiz(), 'setDue', 4);
  expect(done?.words).toBe('Set Due for “Quiz” to Wed, Oct 14.');
  expect(dueOf()).toBe('2026-10-14');
  if (done) undoChange(done.change);
  expect(dueOf()).toBe('');
  pieceMoved(classId, quiz(), 'setDue', 4);
});

it('a No School day pushes what is due on, and days marked and cleared in any order put it back (Z16 Z19 Z20)', () => {
  const told = markNoSchool([classId], wed);
  expect(told?.words).toBe('No School on Wed, Oct 14: 1 Due Date Moved to Thu, Oct 15.');
  markNoSchool([classId], thu);
  expect(dueOf()).toBe('2026-10-16');
  expect(markSchool(classId, wed)?.words).toBe('1 Due Date Moved Back.');
  expect(dueOf()).toBe('2026-10-14');
  markSchool(classId, thu);
  expect([dueOf(), readNoSchool(classId)]).toEqual(['2026-10-14', []]);
});
