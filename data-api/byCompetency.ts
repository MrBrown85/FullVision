// Grading rubric work by its competencies in place of its rubric (the Assignments page's Grade by Competencies). A
// competency that criteria feed shows their level, and a level set on it goes to each of them (teacher/assign-dibels.ts).
import { readAssessment } from './assessments.ts';
import { kept, keptForStudent } from './changes.ts';
import { fieldsOf, handBack, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import { toRowId } from './ids.ts';
import './layer.ts';
import {
  competencyLevelFromCriteria,
  rubricCompetencyIds,
  rubricCompetencyRowKeys,
  rubricCriteriaForTag,
  rubricRowScoreKeys,
} from '../shared/calc.ts';
import { UNLINKED_TAG_ID } from '../shared/constants.ts';
import { getSectionForTag, getTagById } from '../shared/data-learning-map.ts';
import { scoreKeyInfo } from '../shared/data-lookups.ts';
import { cssColor } from '../shared/data-utilities.ts';
import { Grader } from '../shared/grader.ts';
import type { MarkingLevel } from './marking.ts';
import { readFourLevels, readMarking, rubricOf } from './marking.ts';
import type { Cell, Level, Saved } from './marks.ts';
import { levelOn, readMark, refusal, save } from './marks.ts';
import { pieceOf } from './piece.ts';
import { undoably } from './typed.ts';

export interface CompetencyRow {
  readonly id: RowId;
  readonly name: string;
  /** Its words, where they say more than its name. */
  readonly words: string;
  /** Its section's. '' for a criterion, or a competency that has none. */
  readonly colour: string;
}

function colourOf(classId: ClassId, key: unknown): string {
  const colour = textOf(fieldsOf(getSectionForTag(classId, textOf(key)))['color']);
  return colour && cssColor(colour);
}

/** The competencies its criteria feed, then each criterion that feeds none. */
export const readCompetencyRows = kept((classId: ClassId, assessmentId: AssessmentId): readonly CompetencyRow[] => {
  const piece = pieceOf(classId, assessmentId) ?? {};
  const rows = listOf(rubricCompetencyRowKeys(classId, handBack(piece))).flatMap(key => {
    const { label, text } = fieldsOf(scoreKeyInfo(classId, handBack(handBack(piece)), textOf(key)));
    if (!label) return [];
    const says = { name: textOf(label), words: textOf(text) === textOf(label) ? '' : textOf(text) };
    return [{ id: toRowId(key), ...says, colour: colourOf(classId, key) }];
  });
  return rows.length ? rows : [{ id: toRowId(UNLINKED_TAG_ID), name: 'Overall', words: '', colour: '' }];
});

/** The competencies on the work that no part of its rubric scores: "Competencies Not in the Rubric". Each has a level of its
    own (teacher/assign-rubric-grading.ts). None on work with no rubric, whose competencies are its rows. */
export const readExtraRows = kept((classId: ClassId, assessmentId: AssessmentId): readonly CompetencyRow[] => {
  const piece = pieceOf(classId, assessmentId) ?? {};
  if (!rubricOf(classId, assessmentId).criteria.length) return [];
  const scored = listOf(rubricCompetencyIds(classId, handBack(piece)));
  return listOf(piece['tagIds'])
    .filter(id => !scored.includes(id))
    .flatMap(id => {
      const { id: known, label, text } = fieldsOf(getTagById(classId, textOf(id)));
      if (!known) return [];
      const [name, words] = [textOf(label) || textOf(text), textOf(text)];
      return [{ id: toRowId(id), name, words: words === name ? '' : words, colour: colourOf(classId, id) }];
    });
});

const isExtra = ({ classId, assessmentId }: Cell, rowId: RowId): boolean =>
  readExtraRows(classId, assessmentId).some(({ id }) => id === rowId);

/** The levels a competency can be given: the rubric's, or the four on one that is not in the rubric. */
export const levelsFor = (cell: Cell, rowId: RowId): readonly MarkingLevel[] =>
  isExtra(cell, rowId) ? readFourLevels(cell.classId) : (readMarking(cell.classId, cell.assessmentId)?.levels ?? []);

export interface CompetencyMark {
  /** 0 for none. */
  readonly level: number;
  readonly plusMinus: -1 | 0 | 1;
  /** Its criteria disagree, so this is the lowest, and takes no + or −. */
  readonly isMixed: boolean;
}

const ownMark = (own: Level | null | undefined): CompetencyMark => ({
  level: own?.level ?? 0,
  plusMinus: own?.plusMinus ?? 0,
  isMixed: false,
});

/** From the criteria that feed it, else its own. */
function fedMark({ classId, studentId, assessmentId }: Cell, id: RowId, own: Level | null | undefined): CompetencyMark {
  const piece = pieceOf(classId, assessmentId) ?? {};
  if (!listOf(rubricCriteriaForTag(classId, handBack(handBack(piece)), id)).length) return ownMark(own);
  const from = fieldsOf(competencyLevelFromCriteria(classId, studentId, handBack(handBack(piece)), id));
  const [isMixed, mod] = [from['mixed'] === true, numberOf(from['mod']) ?? 0];
  return { level: numberOf(from['score']) ?? 0, plusMinus: isMixed || !mod ? 0 : mod > 0 ? 1 : -1, isMixed };
}

/** The mark on any row, one the class's learning map doesn't have too. */
export const competencyMarkOn = (cell: Cell, id: RowId): CompetencyMark => fedMark(cell, id, levelOn(cell, id));

export const readCompetencyMarks = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Readonly<Record<RowId, CompetencyMark>> => {
    const cell = { classId, studentId, assessmentId };
    const { levels } = readMark(cell);
    return Object.fromEntries([
      ...readCompetencyRows(classId, assessmentId).map(({ id }) => [id, fedMark(cell, id, levels[id])] as const),
      ...readExtraRows(classId, assessmentId).map(({ id }) => [id, ownMark(levelOn(cell, id))] as const),
    ]);
  },
);

/** Gives a competency a level, through every criterion that feeds it, or with null clears them. */
export function giveCompetencyLevel(cell: Cell, rowId: RowId, level: Level | null): Saved {
  const { classId, studentId, assessmentId } = cell;
  const keys = listOf(rubricRowScoreKeys(classId, handBack(pieceOf(classId, assessmentId) ?? {}), rowId)).map(textOf);
  const isThere = keys.length > 0 && readAssessment(classId, assessmentId)?.scoring === 'levels';
  const write = () =>
    keys
      .map((key): unknown =>
        Grader.setLevel(classId, studentId, assessmentId, key, level?.level ?? 0, level?.plusMinus ?? 0),
      )
      .every(answer => answer !== false);
  return undoably(cell, () => save(cell, refusal(cell, 'levels') ?? (isThere ? null : 'not found'), write));
}
