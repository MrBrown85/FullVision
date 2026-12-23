// The Comment Bank: the comments a teacher keeps on a rubric, for each criterion and for the Overall Comment. A kept
// comment can hold a blank where the student's first name goes.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, RowId } from './ids.ts';
import { getRubricById, RubricComments } from './layer.ts';
import { pieceOf } from './piece.ts';

export interface KeptComment {
  /** The key of the level it was kept at, on the rubric's own levels. 0 on an overall comment. */
  readonly level: number;
  readonly words: string;
  /** How many students in the class have it, on any work with this rubric. */
  readonly count: number;
}

/** How long a kept comment can be. */
export const LONGEST_KEPT = RubricComments.MAX_TEXT;

const criterionIn = (value: unknown) => {
  const { id, comments } = fieldsOf(value);
  const all = listOf(comments).map(each => {
    const { level, text } = fieldsOf(each);
    return { level: numberOf(level) ?? 0, text: textOf(text) };
  });
  return { id: textOf(id), comments: all.filter(({ level, text }) => level >= 1 && text) };
};

/** The work's rubric. Its id is '' where it has none or it can't be found. */
function rubricOf(classId: ClassId, assessmentId: AssessmentId) {
  const { rubricId, rubric_id: sent } = pieceOf(classId, assessmentId) ?? {};
  const { id, criteria, overallComments } = fieldsOf(getRubricById(classId, textOf(rubricId ?? sent)));
  const overall = listOf(overallComments).map(textOf).filter(Boolean);
  return { id: textOf(id), criteria: listOf(criteria).map(criterionIn), overall };
}

/** What is kept for a criterion, or with '' for the Overall Comment, in the rubric's order. Null when the work has no rubric
    or no such criterion. */
export const readKeptComments = kept(
  (classId: ClassId, assessmentId: AssessmentId, rowId: RowId | ''): readonly KeptComment[] | null => {
    const rubric = rubricOf(classId, assessmentId);
    if (rubric.id && !rowId) {
      const counts = RubricComments.overallUses(classId, rubric.id);
      return rubric.overall.map(words => ({ level: 0, words, count: counts[words] ?? 0 }));
    }
    const criterion = rubric.criteria.find(({ id }) => id === rowId);
    if (!criterion) return null;
    const counts = RubricComments.uses(classId, rubric.id, criterion);
    return criterion.comments.map(({ level, text }) => ({
      level,
      words: text,
      count: counts[`${level}|${text}`] ?? 0,
    }));
  },
);

/** Keeps one more. Answers whether it was: not when there are 40, or this is one of them. */
export function keepComment(
  classId: ClassId,
  assessmentId: AssessmentId,
  rowId: RowId | null,
  level: number,
  words: string,
): boolean {
  const { id } = rubricOf(classId, assessmentId);
  if (!id || !may(classId, 'edit')) return false;
  return rowId
    ? RubricComments.addCriterionComment(classId, id, rowId, level, words)
    : RubricComments.addOverallComment(classId, id, words);
}

/** What is left of a comment once every kept one in it, with this name filled in, is taken out. */
export const newWords = (comment: string, kept: readonly string[], name: string): string =>
  RubricComments.newPart(comment, [...kept], name);

export const fillName = (words: string, name: string): string => RubricComments.fill(words, name);

/** A blank for the name. Only the whole name: "Al" in "Also" stays. */
export const blankName = (words: string, name: string): string => RubricComments.slot(words, name);
