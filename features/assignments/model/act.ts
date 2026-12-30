// What a press or a box left does in an open card's grading: the rule and the save together. Each answers with what to
// tell the teacher, or null for nothing. What a level, a comment or a status does is what it does in the Grader.
import type { CompetencyMark } from '../../../data-api/byCompetency.ts';
import { giveCompetencyLevel, levelsFor, readCompetencyMarks } from '../../../data-api/byCompetency.ts';
import { readPoints } from '../../../data-api/grading.ts';
import { backToGroup } from '../../../data-api/groupRows.ts';
import type { CheckId, RowId } from '../../../data-api/ids.ts';
import type { MarkingLevel, RowComment } from '../../../data-api/marking.ts';
import {
  giveRowComment,
  giveRowLevel,
  readBoxes,
  readMarked,
  readMarking,
  typeTick,
} from '../../../data-api/marking.ts';
import type { Cell, Saved, Status } from '../../../data-api/marks.ts';
import { readMark } from '../../../data-api/marks.ts';
import { readStudents } from '../../../data-api/students.ts';
import { typeInBox, typeComplete, typePoints, typeStatus } from '../../../data-api/typed.ts';
import { changeIn, lastChange } from '../../../data-api/undo.ts';
import { LABELS } from './labels.ts';
import type { Told } from './told.ts';
import { done, refused, refusedOf } from './told.ts';

const CLEARED_LASTS = 5000;
const REJOINED_LASTS = 5000;

const levelsOf = ({ classId, assessmentId }: Cell): readonly MarkingLevel[] =>
  readMarking(classId, assessmentId)?.levels ?? [];

/** Offers a cleared score back. */
function cleared({ classId }: Cell, clears: () => Saved): Told | null {
  const { did, change } = changeIn(() => lastChange(classId), clears);
  return did.saved ? done(LABELS.scoreCleared, change, CLEARED_LASTS) : refusedOf(did);
}

/** Picks a level by its key, or clears it when it is the one chosen. */
export function levelPicked(cell: Cell, rowId: RowId, key: number): Told | null {
  const picked = levelsOf(cell).find(level => level.key === key);
  if (!picked) return null;
  const { classId, studentId, assessmentId } = cell;
  const clears = readMarked(classId, studentId, assessmentId).keys[rowId] === key;
  const { level, plusMinus } = picked;
  const give = () => giveRowLevel(cell, rowId, clears ? null : { level, plusMinus });
  return clears ? cleared(cell, give) : refusedOf(give());
}

export const levelCleared = (cell: Cell, rowId: RowId): Told | null =>
  readMark(cell).levels[rowId] ? cleared(cell, () => giveRowLevel(cell, rowId, null)) : null;

/** Puts − (-1) or + (1) on the chosen level, or takes it off. It does nothing where the level can't have it. */
export function signPicked(cell: Cell, rowId: RowId, sign: -1 | 1): Told | null {
  const { classId, studentId, assessmentId } = cell;
  const key = readMarked(classId, studentId, assessmentId).keys[rowId];
  const chosen = levelsOf(cell).find(level => level.key === key);
  const now = readMark(cell).levels[rowId];
  if (!now || !(sign === 1 ? chosen?.takesPlus : chosen?.takesMinus)) return null;
  return refusedOf(giveRowLevel(cell, rowId, { ...now, plusMinus: now.plusMinus === sign ? 0 : sign }));
}

/** The same three on a competency of rubric work, which goes through the criteria that feed it. */
export function competencyPicked(cell: Cell, rowId: RowId, key: number): Told | null {
  const picked = levelsFor(cell, rowId).find(level => level.key === key);
  if (!picked) return null;
  const now = competencyNow(cell, rowId);
  const clears = now?.level === picked.level && !now.isMixed;
  const give = () => giveCompetencyLevel(cell, rowId, clears ? null : { level: picked.level, plusMinus: 0 });
  return clears ? cleared(cell, give) : refusedOf(give());
}

export const competencyCleared = (cell: Cell, rowId: RowId): Told | null =>
  competencyNow(cell, rowId)?.level ? cleared(cell, () => giveCompetencyLevel(cell, rowId, null)) : null;

export function competencySigned(cell: Cell, rowId: RowId, sign: -1 | 1): Told | null {
  const now = competencyNow(cell, rowId);
  const at = levelsFor(cell, rowId).find(({ level }) => level === now?.level);
  if (!now || !at || now.isMixed || !(sign === 1 ? at.takesPlus : at.takesMinus)) return null;
  const plusMinus = now.plusMinus === sign ? 0 : sign;
  return refusedOf(giveCompetencyLevel(cell, rowId, { level: at.level, plusMinus }));
}

const competencyNow = ({ classId, studentId, assessmentId }: Cell, rowId: RowId): CompetencyMark | undefined =>
  readCompetencyMarks(classId, studentId, assessmentId)[rowId];

export const boxTicked = (cell: Cell, rowId: RowId, checkId: CheckId, isOn: boolean): Told | null =>
  refusedOf(typeTick(cell, rowId, checkId, isOn));

/** Complete or Incomplete. The one that is on comes off. */
export const markPicked = (cell: Cell, isComplete: boolean): Told | null =>
  refusedOf(typeComplete(cell, readMark(cell).complete === isComplete ? null : isComplete));

const DOUBLE_PRESS = 300;
let pressed = { on: '', at: 0 };

/** Missing, Excused or Late. The one that is on comes off. The second press of a double counts for nothing. */
export function statusPicked(cell: Cell, status: Status): Told | null {
  const on = [cell.studentId, cell.assessmentId, status].join('|');
  const at = Date.now();
  if (pressed.on === on && at - pressed.at < DOUBLE_PRESS) return null;
  pressed = { on, at };
  return refusedOf(typeStatus(cell, readMark(cell).status === status ? null : status));
}

/** Saves the Score box. `name` is who a refusal names. The box then takes the saved score again, which puts a typo back. */
export function scoreLeft(cell: Cell, text: string, name: string): Told | null {
  const { points, problem } = readPoints(cell, text, name);
  if (problem || points === readMark(cell).points) return refused(problem);
  return refusedOf(typePoints(cell, points));
}

/** Saves the Overall Comment, when it is left and when typing in it rests. */
export function commentLeft(cell: Cell, text: string): Told | null {
  const comment = text.trim();
  return comment === readBoxes(cell.classId, cell.studentId, cell.assessmentId).comment
    ? null
    : refusedOf(typeInBox(cell, comment));
}

/** Saves a comment on a row, when it is left. Emptied, it is taken off. */
export function rowCommentLeft(cell: Cell, rowId: RowId, which: RowComment, text: string): Told | null {
  const { classId, studentId, assessmentId } = cell;
  const comment = text.trim();
  const saved = readBoxes(classId, studentId, assessmentId).rows[rowId]?.[which] ?? '';
  return comment === saved ? null : refusedOf(giveRowComment(cell, rowId, which, comment));
}

/** Back to Group Grade, once agreed. Its message is the Grader's, with an Undo that gives their own marks back. */
export function wentBackToGroup(cell: Cell): Told | null {
  const { did, change } = changeIn(
    () => lastChange(cell.classId),
    () => backToGroup(cell),
  );
  if (!did) return null;
  const name = readStudents(cell.classId, 'lastName').find(({ id }) => id === cell.studentId)?.name ?? '';
  return done(`${name} ${LABELS.backToGroup}`, change, REJOINED_LASTS);
}
