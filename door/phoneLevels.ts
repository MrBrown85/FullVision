// The levels the phone app gives. The new database keeps the day work was first graded, and an Overall Comment apart from
// a level, so here only one thing is the phone's own: a chosen level can be taken off Missing or Excused work.
import type { CompetencyMark } from '../data-api/byCompetency.ts';
import { readCompetencyMarks, readCompetencyRows, readExtraRows, partsFor } from './byCompetency.ts';
import { readAssessment } from './assessments.ts';
import type { RowId } from './ids.ts';
import type { Cell, Level, Saved } from './marks.ts';
import { giveTo, readMark, refusal } from './marks.ts';
import { markOn } from './separate.ts';
import { undoably } from './typed.ts';

export { readCompetencyRows as readPhoneRows } from './byCompetency.ts';
export { typeTick as typePhoneTick } from './marking.ts';

export const readPhoneMark = (cell: Cell, rowId: RowId): CompetencyMark =>
  readCompetencyMarks(cell.classId, cell.studentId, cell.assessmentId)[rowId] ?? {
    level: 0,
    plusMinus: 0,
    isMixed: false,
  };

/** Whether the student has a level or a score on the work, on a row it no longer has too. */
export const isGradedOnPhone = (cell: Cell): boolean =>
  Object.values(markOn(cell).parts).some(({ part, put }) => (part === 'level' || part === 'score') && put !== null);

function rowRefusal(cell: Cell, rowId: RowId) {
  const { classId, assessmentId } = cell;
  const rows = [
    ...(readAssessment(classId, assessmentId)?.rows ?? []),
    ...readCompetencyRows(classId, assessmentId),
    ...readExtraRows(classId, assessmentId),
  ];
  return refusal(cell, 'levels') ?? (rows.some(({ id }) => id === rowId) ? null : 'not found');
}

/** A level on a criterion or a competency: one that criteria feed goes to each of them. Null takes it off. */
export function givePhoneLevel(cell: Cell, rowId: RowId, level: Level | null): Saved {
  const write = () => giveTo(cell, rowRefusal(cell, rowId), partsFor(cell, rowId, level));
  return level === null && readMark(cell).locked ? write() : undoably(cell, write, rowId);
}

/** The same level again, with the + or − just tapped, or with none. */
export const givePhoneSign = (cell: Cell, rowId: RowId, level: Level): Saved => givePhoneLevel(cell, rowId, level);
