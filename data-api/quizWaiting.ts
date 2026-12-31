// Whose tries at a quiz wait for the teacher: an answer only they can mark, a try nobody has confirmed, or one that marks
// differently since it was. A quiz is To Grade until then, over a grade already given too.
import type { Json } from '../layer/change.ts';
import { isSame, markKey } from '../layer/change.ts';
import { quizFor } from '../layer/grades/for-class.ts';
import { suggest } from '../layer/grades/quiz-scores.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { isLocked } from './pressed.ts';

interface QuizWaiting {
  /** Answers to mark. With none, its scores wait to be confirmed. */
  readonly toAssess: number;
  /** When their last try was sent. */
  readonly sentAt: string;
}

/** Null: nothing of theirs waits. */
export const quizWaiting = kept(
  (classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): QuizWaiting | null => {
    const { changes, tries, work } = layer();
    const its = work.read(classId, assessmentId);
    if (!its?.quiz || its.isDraft || isLocked({ classId, studentId, assessmentId })) return null;
    const cell = { student: studentId, work: assessmentId };
    const sent = tries.of(classId, cell).filter(({ sentAt }) => sentAt);
    const grades = sent.length ? classGrades(classId) : null;
    const quiz = grades && quizFor(grades, work, classId, assessmentId);
    if (!quiz) return null;
    const mark = changes.read(classId, markKey(cell));
    const { tries: marked, counted } = suggest(quiz, sent, mark);
    const toAssess = marked.reduce((sum, { waiting }) => sum + waiting, 0);
    const now = counted && {
      try: counted.try,
      earned: counted.earned,
      possible: counted.possible,
      questions: counted.questions,
    };
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- plain data, as Confirm keeps it (layer/tries.ts)
    const isConfirmed = now !== null && isSame(mark.parts['quiz/']?.put, now as unknown as Json);
    if (!toAssess && isConfirmed) return null;
    return {
      toAssess,
      sentAt: sent.reduce((last, each) => (each.sentAt && each.sentAt > last ? each.sentAt : last), ''),
    };
  },
);
