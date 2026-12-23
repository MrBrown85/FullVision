// What is waiting for the teacher in a class whose students have a page: work to grade, grades to return, and questions.
// The rules are shared/grader.ts's (GraderWork), so every screen counts the same.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId, toStudentId } from './ids.ts';
import {
  formatShortDate,
  getQuestionsWaiting,
  getReflectOnFeedback,
  getReturnSettings,
  getStudentSubmission,
  GraderQuiz,
  GraderWork,
  GradeState,
  WritingWork,
} from './layer.ts';
import { pieceOf } from './piece.ts';
import { everyone } from './students.ts';

/** One kind of waiting, over the students and assessments asked about. */
export interface Count {
  readonly total: number;
  readonly students: readonly StudentId[];
  readonly assessments: readonly AssessmentId[];
}

/** Null for a kind the class doesn't use. */
export interface Waiting {
  /** Work in and not graded. A pair or group graded together counts once. */
  readonly toGrade: Count | null;
  /** Grades the students can't see yet. */
  readonly toReturn: Count | null;
  readonly questions: Count | null;
}

/** What a student handed in. */
export interface CameIn {
  readonly how: 'paper' | 'teacher' | 'student';
  /** "Oct 30". */
  readonly day: string;
  readonly photos: number;
  /** "2 photos", "Writing · 1 photo", "Pages File". */
  readonly what: string;
}

/** The marks beside a score. */
export interface CellWaiting {
  /** Graded, and not returned. */
  readonly draft: boolean;
  readonly toGrade: boolean;
  /** Sent back for another try, and nothing in yet. */
  readonly revising: boolean;
  /** The day the student asked a question that has no answer yet, '' if it has none. Null when there is no question. */
  readonly asked: string | null;
  readonly cameIn: CameIn | null;
}

/** Whether students see a grade only once it is returned. */
export const holdsGrades = kept((classId: ClassId): boolean => {
  const settings = getReturnSettings(classId);
  return settings.student_page && Boolean(GradeState.holds(settings));
});
const takesWork = kept((classId: ClassId, assessmentId: AssessmentId): boolean =>
  Boolean(GraderWork.workOn(classId, pieceOf(classId, assessmentId))),
);
/** Whether work can be sent back for another try. */
export const takesRevisions = kept((classId: ClassId): boolean => Boolean(GraderWork.revisionsOnInClass(classId)));

interface Question {
  readonly studentId: StudentId;
  readonly assessmentId: AssessmentId;
  readonly asked: string;
}

const shortDay = (time: unknown): string => textOf(formatShortDate(textOf(time).slice(0, 10)));

/** Null while the class takes no questions. */
const readQuestions = kept((classId: ClassId): readonly Question[] | null => {
  if (!getReflectOnFeedback(classId)) return null;
  return listOf(getQuestionsWaiting(classId)).map(row => {
    const question = fieldsOf(row);
    const isFollowUp = Boolean(question['follow_up']) && !question['follow_up_answer'];
    const time = (isFollowUp && textOf(question['sense_now_at'])) || question['sent_at'];
    return {
      studentId: toStudentId(question['enrollment_id']),
      assessmentId: toAssessmentId(question['assessment_id']),
      asked: shortDay(time),
    };
  });
});

/** Adds up one kind: `find` gives the students waiting on an assessment, and how many that counts as. */
function countOf(
  assessmentIds: readonly AssessmentId[],
  find: (assessmentId: AssessmentId) => { readonly students: readonly StudentId[]; readonly count?: number },
): Count {
  const found = assessmentIds.map(id => ({ id, ...find(id) })).filter(({ students }) => students.length);
  return {
    total: found.reduce((sum, { students, count }) => sum + (count ?? students.length), 0),
    students: [...new Set(found.flatMap(({ students }) => students))],
    assessments: found.map(({ id }) => id),
  };
}

const idsOf = (list: unknown): readonly StudentId[] => listOf(list).map(toStudentId);

/** Everyone in the class with a draft on the work: the count and each cell read it here, so it is worked out once. */
const readDrafts = kept((classId: ClassId, assessmentId: AssessmentId): readonly StudentId[] => {
  const students = everyone(classId).map(({ id }) => id);
  return holdsGrades(classId) ? idsOf(GraderWork.draftsIn(classId, assessmentId, students)) : [];
});

/** Counted over these students and assessments alone: the ones a page is showing. */
export const readWaiting = kept(
  (classId: ClassId, studentIds: readonly StudentId[], assessmentIds: readonly AssessmentId[]): Waiting => {
    const questions = readQuestions(classId);
    return {
      toGrade: GraderWork.workOnInClass(classId)
        ? countOf(assessmentIds, id => {
            const counts = GraderWork.workCounts(classId, id, [...studentIds]);
            return { students: idsOf(counts.ids['tograde']), count: counts.tograde };
          })
        : null,
      toReturn: holdsGrades(classId)
        ? countOf(assessmentIds, id => {
            const drafts = readDrafts(classId, id);
            return { students: studentIds.filter(sid => drafts.includes(sid)) };
          })
        : null,
      questions:
        questions &&
        countOf(assessmentIds, id => ({
          students: studentIds.filter(sid => questions.some(q => q.studentId === sid && q.assessmentId === id)),
        })),
    };
  },
);

function cameIn(classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): CameIn | null {
  const sent: unknown = getStudentSubmission(classId, studentId, assessmentId);
  if (!sent) return null;
  const work = fieldsOf(sent);
  const byTeacher = work['sent_by'] === 'teacher' ? 'teacher' : 'student';
  const photos = listOf(work['files']).length;
  return {
    how: work['on_paper'] ? 'paper' : byTeacher,
    day: shortDay(work['sent_at'] || work['created_at']),
    photos,
    what: textOf(WritingWork.words(work, `${photos} ${photos === 1 ? 'photo' : 'photos'}`, 0)),
  };
}

export const readCellWaiting = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): CellWaiting => {
    const sent = takesWork(classId, assessmentId) ? cameIn(classId, studentId, assessmentId) : null;
    const question = readQuestions(classId)?.find(
      each => each.studentId === studentId && each.assessmentId === assessmentId,
    );
    return {
      draft: readDrafts(classId, assessmentId).includes(studentId),
      toGrade: sent !== null && GraderWork.workStateOf(classId, assessmentId, studentId) === 'tograde',
      revising: takesRevisions(classId) && GraderWork.revisionStateOf(classId, studentId, assessmentId) === 'revising',
      asked: question ? question.asked : null,
      cameIn: sent,
    };
  },
);

/** Asks the server for quiz answers to grade, which don't come with the class, and counts them as they arrive. For a page
 * that shows the counts, as it opens. It may be asked often: each quiz is read at most every two minutes. */
export const lookForQuizzes = (classId: ClassId): void => GraderQuiz.load(classId, noteChoice);
