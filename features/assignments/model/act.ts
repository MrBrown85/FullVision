// What a press or a box left does in an open card's grading: the rule and the save together. Each answers with what to
// tell the teacher, or null for nothing. What a level, a comment or a status does is what it does in the Grader.
import type { CompetencyMark } from '../../../data-api/byCompetency.ts';
import { giveCompetencyLevel, levelsFor, readCompetencyMarks } from '../../../data-api/byCompetency.ts';
import { readPoints } from '../../../data-api/grading.ts';
import { backToGroup } from '../../../data-api/groupRows.ts';
import type { RowId } from '../../../data-api/ids.ts';
import type { MarkingLevel } from '../../../data-api/marking.ts';
import { giveRowLevel, readMarked, readMarking } from '../../../data-api/marking.ts';
import type { Cell, Saved } from '../../../data-api/marks.ts';
import { readMark } from '../../../data-api/marks.ts';
import { readStudents } from '../../../data-api/students.ts';
import { typePoints } from '../../../data-api/typed.ts';
import { changeIn, lastChange } from '../../../data-api/undo.ts';
import { LABELS } from './labels.ts';
import type { Told } from './told.ts';
import { done, refused, refusedOf } from './told.ts';

export {
  boxTicked,
  commentLeft,
  markPicked,
  plusMinusPicked as signPicked,
  rowCommentLeft,
  statusPicked,
} from '../../../data-api/gradePresses.ts';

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

/** Saves the Score box. `name` is who a refusal names. The box then takes the saved score again, which puts a typo back. */
export function scoreLeft(cell: Cell, text: string, name: string): Told | null {
  const { points, problem } = readPoints(cell, text, name);
  if (problem || points === readMark(cell).points) return refused(problem);
  return refusedOf(typePoints(cell, points));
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
