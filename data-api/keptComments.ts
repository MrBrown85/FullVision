// The Comment Bank: the comments a teacher keeps on a rubric, for each criterion and for the Overall Comment. A kept
// comment can hold a blank where the student's first name goes.
import { displayNameFirst } from '../shared/names-and-dates.ts';
import { RubricComments } from '../shared/rubric-comments.ts';
import { may } from './access.ts';
import { kept, keptForStudent } from './changes.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import { toRowId } from './ids.ts';
import { readMarked } from './marking.ts';
import type { Saved } from './marks.ts';
import { readMark } from './marks.ts';
import { layer } from './parts.ts';
import { rubricOf } from './rubricOf.ts';

export interface KeptComment {
  /** The key of the level it was kept at, on the rubric's own levels. 0 on an overall comment. */
  readonly level: number;
  readonly words: string;
  /** How many students in the class have it, on any work with this rubric. */
  readonly count: number;
}

export interface LastComment {
  /** The work it was on. */
  readonly title: string;
  readonly words: string;
}

/** full: 40 are kept there. */
type Kept = Saved | { readonly saved: false; readonly why: 'full' };

/** How long a kept comment can be. */
export const LONGEST_KEPT = RubricComments.MAX_TEXT;

export const fillName = (words: string, name: string): string => RubricComments.fill(words, name);

/** For each of these, how many students in the class have it, on any work with this rubric. One counts once. */
function usesOf(
  classId: ClassId,
  assessmentId: AssessmentId,
  comments: readonly string[],
  readOn: (studentId: StudentId, assessmentId: AssessmentId) => string,
): readonly number[] {
  const { work, students } = layer();
  const rubric = rubricOf(classId, assessmentId)?.id;
  const pieces = work.list(classId).filter(each => each.rubric === rubric);
  const all = students.list(classId).map(student => ({
    name: displayNameFirst(student),
    said: pieces.map(({ id }) => readOn(student.id, id)).filter(Boolean),
  }));
  return comments.map(
    words => all.filter(({ name, said }) => said.some(one => one.includes(fillName(words, name)))).length,
  );
}

const commentOn =
  (classId: ClassId, rowId: RowId) =>
  (studentId: StudentId, assessmentId: AssessmentId): string =>
    readMarked(classId, studentId, assessmentId).comments[rowId]?.comment ?? '';

/** What is kept for a criterion, or with '' for the Overall Comment, in the rubric's order. Null when the work has no rubric
    or no such criterion. */
export const readKeptComments = kept(
  (classId: ClassId, assessmentId: AssessmentId, rowId: RowId | ''): readonly KeptComment[] | null => {
    const rubric = rubricOf(classId, assessmentId);
    const row = rubric?.rows.find(({ id }) => id === rowId);
    if (!rubric || (rowId && !row)) return null;
    const comments = row ? row.comments : rubric.comments.map(words => ({ level: 0, text: words }));
    const uses = usesOf(
      classId,
      assessmentId,
      comments.map(each => each.text),
      row ? commentOn(classId, row.id) : (studentId, id) => readMark({ classId, studentId, assessmentId: id }).comment,
    );
    return comments.map(({ level, text }, i) => ({ level, words: text, count: uses[i] ?? 0 }));
  },
);

/** The student's latest comment on this criterion's competencies, from work dated before this. Null for none. */
export const readLastComment = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId, rowId: RowId): LastComment | null => {
    const { work } = layer();
    const on = rubricOf(classId, assessmentId)?.rows.find(({ id }) => id === rowId)?.competencies ?? [];
    const day = work.read(classId, assessmentId)?.assigned;
    if (!on.length || !day) return null;
    const said = work.list(classId).flatMap(({ id, assigned, title }) => {
      if (id === assessmentId || !assigned || assigned >= day) return [];
      const rows = rubricOf(classId, id)?.rows.filter(row => row.competencies.some(each => on.includes(each))) ?? [];
      const words = rows.map(row => commentOn(classId, row.id)(studentId, id)).find(Boolean);
      return words ? [{ assigned, title, words }] : [];
    });
    // Of two on one day, the last listed.
    const last = said.reduce<(typeof said)[number] | null>(
      (best, each) => (best && each.assigned < best.assigned ? best : each),
      null,
    );
    return last && { title: last.title, words: last.words };
  },
);

/** Keeps one more, with no `rowId` for the Overall Comment, which has no levels. */
export function keepComment(
  classId: ClassId,
  assessmentId: AssessmentId,
  rowId: RowId | null,
  level: number,
  words: string,
): Kept {
  if (!may(classId, 'edit')) return { saved: false, why: 'not allowed' };
  const { things, rubrics } = layer();
  const id = rubricOf(classId, assessmentId)?.id;
  const rubric = id && rubrics.read(classId, id);
  const row = rubric && rowId ? rubric.rows.find(({ origin }) => toRowId(origin) === rowId) : null;
  const text = words.trim().slice(0, LONGEST_KEPT).trim();
  if (!rubric || (rowId && !row) || !text) return { saved: false, why: 'not found' };
  if ((row ?? rubric).comments.length >= RubricComments.MAX_COMMENTS) return { saved: false, why: 'full' };
  if (row) {
    if (!(level >= 1) || row.comments.some(each => each.level === level && each.text === text))
      return { saved: false, why: 'not found' };
    things.set(classId, 'criterion', row.id, { comments: [...row.comments, { level, text }] });
  } else {
    if (rubric.comments.includes(text)) return { saved: false, why: 'not found' };
    things.set(classId, 'rubric', rubric.id, { comments: [...rubric.comments, text] });
  }
  return { saved: true };
}

/** What is left of a comment once every kept one in it, with this name filled in, is taken out. */
export const newWords = (comment: string, all: readonly string[], name: string): string =>
  RubricComments.newPart(comment, [...all], name);

/** A blank for the name. Only the whole name: "Al" in "Also" stays. */
export const blankName = (words: string, name: string): string => RubricComments.slot(words, name);
