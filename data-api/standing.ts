// Where one student's grade on a piece of work stands: given to them, or waiting to be, and what holds it back.
import type { Held } from '../layer/change.ts';
import { isAlike, markKey } from '../layer/change.ts';
import { quizFor } from '../layer/grades/for-class.ts';
import { suggest } from '../layer/grades/quiz-scores.ts';
import { isWithheld } from '../layer/limits.ts';
import { openReturns } from '../layer/returns.ts';
import { copyOf } from '../layer/view.ts';
import { text } from '../layer/reads.ts';
import type { Cell as Place } from '../layer/work.ts';
import type { Cell } from './marks.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { isShownOn, markOn } from './separate.ts';

const classIn = (classId: ClassId) => layer().things.read(classId, 'class', classId);

/** Whether students see a grade only once it is returned. */
export const holdsGrades = kept((classId: ClassId): boolean => {
  const its = classIn(classId);
  return Boolean(its?.studentPage) && its?.returns === 'on_return';
});

/** Whether students hand in work in this class, and so whether it can be sent back for another try. */
export const takesRevisions = kept((classId: ClassId): boolean => {
  const its = classIn(classId);
  return Boolean(its?.studentPage && its.sendWork);
});

/** Whether the student sent a quiz with an answer only the teacher can mark, and it isn't marked. */
function hasToAssess(classId: ClassId, { student, work }: Place): boolean {
  const { changes, tries, work: assessments } = layer();
  const sent = tries.of(classId, { student, work }).filter(({ sentAt }) => sentAt);
  const grades = sent.length ? classGrades(classId) : null;
  const quiz = grades && quizFor(grades, assessments, classId, work);
  return quiz ? suggest(quiz, sent, changes.read(classId, markKey({ student, work }))).waiting > 0 : false;
}

export const isUnassessed = kept((classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): boolean =>
  hasToAssess(classId, { student: studentId, work: assessmentId }),
);

/** Return, Take Back and Return for Revision, over the layer that is open. */
export const returning = () => openReturns({ ...layer(), hasToAssess });

/** Asked to do it again. open: nothing has come since. sent: it is in. grading: and marked since. */
export function revisionState({ classId, studentId, assessmentId }: Cell): 'open' | 'sent' | 'grading' | null {
  const state = returning().revisionOf(classId, { student: studentId, work: assessmentId })?.state;
  return state === 'returned' ? null : (state ?? null);
}

/** What a Return would give of it now, as far as the work still has the rows. */
export const givenNow = (cell: Cell): readonly Held[] => copyOf(markOn(cell)).filter(isShownOn(cell));

/** What the student has been given of it is not what it now is. */
const isChanged = (cell: Cell): boolean =>
  !isAlike(givenNow(cell), (markOn(cell).returned.given ?? []).filter(isShownOn(cell)));

/** draft: it waits for a Return. Missing and Excused show, so that work never is. Null: it has no grade. */
export function standOf(cell: Cell): 'draft' | 'returned' | null {
  const { classId, assessmentId } = cell;
  if (layer().work.read(classId, assessmentId)?.scoring === 'reading') return null;
  if (holdsGrades(classId) && isChanged(cell)) return isWithheld(markOn(cell)) ? null : 'draft';
  return givenNow(cell).length ? 'returned' : null;
}

/** The Note for the Report that goes with what the student has: while a returned grade is being changed, the one it was
    returned with. */
export function noteReturned(cell: Cell): string {
  const { parts, returned } = markOn(cell);
  const isHeld = returned.given !== undefined && holdsGrades(cell.classId) && isChanged(cell);
  return text(isHeld ? returned.note : parts['note/']?.put);
}
export const isDraft = (cell: Cell): boolean => standOf(cell) === 'draft';

/** Whether a Return gives this draft: not one asked for again and not marked since, nor a quiz with an answer to assess. */
export function isReturnable(cell: Cell, revision = revisionState(cell), stands = standOf(cell)): boolean {
  const isHeld = revision === 'open' || revision === 'sent';
  return stands === 'draft' && !isHeld && !isUnassessed(cell.classId, cell.assessmentId, cell.studentId);
}
