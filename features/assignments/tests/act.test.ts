import { beforeAll, expect, it } from 'vitest';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toRowId, toStudentId } from '../../../data-api/ids.ts';
import { readMark } from '../../../data-api/marks.ts';
import { undoChange } from '../../../data-api/undo.ts';
import { commentLeft, levelPicked, markPicked, scoreLeft, signPicked, statusPicked } from '../model/act.ts';
import { openMade } from './made.ts';

let classId: ClassId;
const cellOf = (assessment: string, student = 's1') => ({
  classId,
  assessmentId: toAssessmentId(assessment),
  studentId: toStudentId(student),
});
beforeAll(async () => {
  classId = await openMade();
});

it('gives a level, fine-tunes it, and clears it with a way back (G21 G23)', () => {
  const [cell, row] = [cellOf('lab'), toRowId('c1')];
  expect(levelPicked(cell, row, 3)).toBeNull();
  signPicked(cell, row, 1);
  expect(readMark(cell).levels[row]).toEqual({ level: 3, plusMinus: 1 });
  const told = levelPicked(cell, row, 3);
  expect(readMark(cell).levels[row]).toBeUndefined();
  if (told?.change) undoChange(told.change);
  expect(readMark(cell).levels[row]).toEqual({ level: 3, plusMinus: 1 });
});

it('saves a typed 0, clears an emptied box, and refuses a score past the limit, naming who (G12 G13)', () => {
  const cell = cellOf('points');
  expect(scoreLeft(cell, '0', 'Avery')).toBeNull();
  expect(readMark(cell).points).toBe(0);
  expect(scoreLeft(cell, '155', 'Avery')?.words).toMatch(/^Avery: 155 was not saved\./);
  expect(readMark(cell).points).toBe(0);
  scoreLeft(cell, '', 'Avery');
  expect(readMark(cell).points).toBeNull();
});

it('gives no mark to a student marked Excused, and a double press of a status counts once (G15 G27)', () => {
  const cell = cellOf('done');
  statusPicked(cell, 'excused');
  statusPicked(cell, 'excused');
  expect(readMark(cell).status).toBe('excused');
  expect(markPicked(cell, true)?.words).toContain('Take off Missing or Excused');
  expect(readMark(cell).complete).toBeNull();
});

it('saves an Overall Comment, trimmed (G28)', () => {
  commentLeft(cellOf('points', 's2'), ' Clear work. ');
  expect(readMark(cellOf('points', 's2')).comment).toBe('Clear work.');
});

it('takes a comment off when its box is emptied, so it isn’t returned to the student (G28)', () => {
  const cell = cellOf('points', 's3');
  commentLeft(cell, 'Meant for someone else.');
  commentLeft(cell, ' ');
  expect(readMark(cell).comment).toBe('');
});
