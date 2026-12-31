import { beforeAll, expect, it } from 'vitest';
import { readAssignments } from '../../../data-api/classAssignments.ts';
import { dayOf } from '../../../data-api/dayNumbers.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { markNoSchool, markSchool, readNoSchool } from '../../../data-api/noSchool.ts';
import { canUndo, undoChange } from '../../../data-api/undo.ts';
import { toAssessmentId } from '../../../data-api/ids.ts';
import { moveDates, storedDates } from '../../../data-api/workDates.ts';
import { NOTHING_ASKED } from '../model/asked.ts';
import { readMonth } from '../model/calendar.ts';
import { askMove, pieceHidden, pieceMoved } from '../model/calendarAct.ts';
import { TERMS } from '../../../tests/helpers/made-class.ts';
import { madePieceOfWork, openMade } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade({
    work: [madePieceOfWork('undated', 'Undated', { assigned: '', due: '2026-12-20' })],
    fields: { terms: TERMS, studentPage: false },
  });
});
const dueOf = () => readAssignments(classId).find(({ id }) => id === 'points')?.due;
const barOf = (work: string) => {
  const piece = readMonth(classId, '2026-10', NOTHING_ASKED).pieces.find(({ id }) => id === work);
  if (!piece) throw new Error(`${work} is not on the calendar.`);
  return piece;
};
const quiz = () => barOf('points');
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

it('asks before the date assigned crosses the end of a term, and before nothing else (Y17 Y18)', () => {
  const past = 60; // from Oct 10 into Term 2
  expect(askMove(classId, quiz(), 'move', past)).toEqual({
    title: 'Change the Date Assigned?',
    message: '“Quiz” moves out of Term 1’s grades. This changes students’ grades. You can undo it.',
    yes: 'Move It',
  });
  expect(askMove(classId, quiz(), 'due', past)).toBeNull();
  expect(askMove(classId, barOf('read'), 'move', past)).toBeNull();
  expect(askMove(classId, barOf('undated'), 'assigned', 0)?.yes).toBe('Change Date');
});

it('an Undo leaves alone work changed since (Y23)', () => {
  const done = pieceMoved(classId, quiz(), 'due', 1);
  pieceMoved(classId, quiz(), 'due', 1);
  if (!done) throw new Error('Nothing moved.');
  const due = dueOf();
  expect(canUndo(done.change)).toBe(false);
  undoChange(done.change);
  expect(dueOf()).toBe(due);
});

it('in a class that takes no work, only a stored last day moves, or goes when due is past it (Y19 Z7)', () => {
  const id = toAssessmentId('points');
  const stored = () => storedDates(classId, id);
  moveDates(classId, { [id]: { assigned: '2026-10-10', due: '2026-10-20', late: 'until', until: '2026-10-27' } });
  pieceMoved(classId, quiz(), 'move', 7);
  expect(stored()).toEqual({ assigned: '2026-10-17', due: '2026-10-27', late: 'until', until: '2026-11-03' });
  pieceMoved(classId, quiz(), 'due', 14);
  expect(stored()).toMatchObject({ due: '2026-11-10', late: 'keep', until: '' });
  moveDates(classId, { [id]: { assigned: '2026-10-10', due: '2026-10-20', late: 'stop', until: '' } });
  pieceMoved(classId, quiz(), 'move', 7);
  pieceMoved(classId, quiz(), 'noDue', 0);
  expect(stored()).toMatchObject({ due: '', late: 'stop' });
});

it('a No School day moves hidden work too, and never a date assigned (Z17)', () => {
  const id = toAssessmentId('points');
  moveDates(classId, { [id]: { assigned: '2026-10-21', due: '2026-10-21', late: 'keep', until: '' } });
  pieceHidden(classId, quiz());
  markNoSchool([classId], dayOf('2026-10-21') ?? 0);
  expect(storedDates(classId, id)).toMatchObject({ assigned: '2026-10-21', due: '2026-10-22' });
});
