// The levels the phone app gives (teacher-mobile/). They differ from every other screen's (marks.ts) in three ways, kept as
// the phone has them: on work with no date each change is dated today, a competency's + or − sends the Overall Comment
// again with it, and a chosen level can be taken off Missing or Excused work.
import type { CheckId, RowId } from './ids.ts';
import { readAssessment } from './assessments.ts';
import { fieldsOf, handBack, listOf, textOf } from './check.ts';
import './layer.ts';
import { rubricRowScoreKeys } from '../shared/calc.ts';
import { Grader } from '../shared/grader.ts';
import { entriesOf } from './held.ts';
import { rubricOf, tickWith } from './marking.ts';
import type { Cell, Level, Saved } from './marks.ts';
import { readMark, refusal, save } from './marks.ts';
import { pieceOf } from './piece.ts';
import { undoably } from './typed.ts';

/** Every criterion that feeds the row, or the row itself. */
const keysOf = ({ classId, assessmentId }: Cell, rowId: RowId): readonly string[] =>
  listOf(rubricRowScoreKeys(classId, handBack(pieceOf(classId, assessmentId) ?? {}), rowId)).map(textOf);

function giveEach(cell: Cell, rowId: RowId, give: (key: string, isOnRubric: boolean) => unknown): Saved {
  const { classId, assessmentId } = cell;
  const keys = keysOf(cell, rowId);
  const onRubric = rubricOf(classId, assessmentId).criteria.map(({ id }) => textOf(id));
  const isThere = keys.length > 0 && readAssessment(classId, assessmentId)?.scoring === 'levels';
  return save(cell, refusal(cell, 'levels') ?? (isThere ? null : 'not found'), () =>
    keys.map(key => give(key, onRubric.includes(key))).every(answer => answer !== false),
  );
}

/** A level on a criterion or a competency: one that criteria feed goes to each of them. Null takes it off. */
export function givePhoneLevel(cell: Cell, rowId: RowId, level: Level | null): Saved {
  const { classId, studentId, assessmentId } = cell;
  const write = () =>
    giveEach(cell, rowId, (key, isOnRubric) => {
      const given = level?.level ?? 0;
      if (!isOnRubric) return Grader.setLevelOnPhone(classId, studentId, assessmentId, key, given);
      return Grader.setLevelOnPhone(classId, studentId, assessmentId, key, given, level?.plusMinus ?? 0);
    });
  return level === null && readMark(cell).locked ? write() : undoably(cell, write, rowId);
}

/** The same level again, with the + or − just tapped, or with none. */
export function givePhoneSign(cell: Cell, rowId: RowId, { level, plusMinus }: Level): Saved {
  const { classId, studentId, assessmentId } = cell;
  const noteOn = (key: string): string =>
    textOf(
      entriesOf(cell)
        .map(fieldsOf)
        .find(entry => entry['tagId'] === key)?.['note'],
    );
  const write = () =>
    giveEach(cell, rowId, (key, isOnRubric) => {
      const note = isOnRubric ? '' : noteOn(key);
      return Grader.setPlusMinusOnPhone(classId, studentId, assessmentId, key, level, plusMinus, note);
    });
  return undoably(cell, write, rowId);
}

/** Ticks a box or clears it, and gives the level the boxes now come to, unless the teacher picked another by hand. */
export const typePhoneTick = (cell: Cell, rowId: RowId, checkId: CheckId, isOn: boolean): Saved =>
  tickWith(Grader.setLevelOnPhone, cell, rowId, checkId, isOn);
