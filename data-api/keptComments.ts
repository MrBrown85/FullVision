// The Comment Bank: the comments a teacher keeps on a rubric, for each criterion and for the Overall Comment. A kept
// comment can hold a blank where the student's first name goes.
import { may } from './access.ts';
import { kept, keptForStudent } from './changes.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import './layer.ts';
import { RubricComments } from '../shared/rubric-comments.ts';
import { rubricOf } from './marking.ts';
import type { Saved } from './marks.ts';

export interface KeptComment {
  /** The key of the level it was kept at, on the rubric's own levels. 0 on an overall comment. */
  readonly level: number;
  readonly words: string;
  /** How many students in the class have it, on any work with this rubric. */
  readonly count: number;
}

/** How long a kept comment can be. */
export const LONGEST_KEPT = RubricComments.MAX_TEXT;

/** What is kept for a criterion, or with '' for the Overall Comment, in the rubric's order. Null when the work has no rubric
    or no such criterion. */
export const readKeptComments = kept(
  (classId: ClassId, assessmentId: AssessmentId, rowId: RowId | ''): readonly KeptComment[] | null => {
    const { id, criteria, overallComments } = rubricOf(classId, assessmentId);
    if (id && !rowId) {
      const counts = RubricComments.overallUses(classId, id);
      return overallComments.filter(Boolean).map(words => ({ level: 0, words, count: counts[words] ?? 0 }));
    }
    const criterion = criteria.find(each => each.id === rowId);
    if (!criterion) return null;
    const counts = RubricComments.uses(classId, id, criterion);
    return criterion.comments
      .filter(({ level, text }) => text && level >= 1)
      .map(({ level, text }) => ({ level, words: text, count: counts[`${level}|${text}`] ?? 0 }));
  },
);

export interface LastComment {
  /** The work it was on. */
  readonly title: string;
  readonly words: string;
}

/** The student's latest comment on this criterion's competencies, from work dated before this. Null for none. */
export const readLastComment = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId, rowId: RowId): LastComment | null => {
    const criterion = rubricOf(classId, assessmentId).criteria.find(({ id }) => id === rowId);
    const last = RubricComments.lastTime(classId, studentId, assessmentId, criterion);
    return last && { title: last.title, words: last.text };
  },
);

/** full: 40 are kept there. */
type Kept = Saved | { readonly saved: false; readonly why: 'full' };

/** Keeps one more, with no `rowId` for the Overall Comment, which has no levels. */
export function keepComment(
  classId: ClassId,
  assessmentId: AssessmentId,
  rowId: RowId | null,
  level: number,
  words: string,
): Kept {
  if (!may(classId, 'edit')) return { saved: false, why: 'not allowed' };
  const { id, criteria, overallComments } = rubricOf(classId, assessmentId);
  const there = rowId ? (criteria.find(each => each.id === rowId)?.comments ?? []) : overallComments;
  if (there.length >= RubricComments.MAX_COMMENTS) return { saved: false, why: 'full' };
  const isKept = rowId
    ? RubricComments.addCriterionComment(classId, id, rowId, level, words)
    : RubricComments.addOverallComment(classId, id, words);
  return isKept ? { saved: true } : { saved: false, why: 'not found' };
}

/** What is left of a comment once every kept one in it, with this name filled in, is taken out. */
export const newWords = (comment: string, kept: readonly string[], name: string): string =>
  RubricComments.newPart(comment, [...kept], name);

export const fillName = (words: string, name: string): string => RubricComments.fill(words, name);

/** A blank for the name. Only the whole name: "Al" in "Also" stays. */
export const blankName = (words: string, name: string): string => RubricComments.slot(words, name);
