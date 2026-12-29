// What is waiting for the teacher in a class whose students have a page: work to grade, grades to return, and questions.
// The rules are shared/grader.ts's (GraderWork), so every screen counts the same.
import { kept, keptForStudent } from './changes.ts';
import { fieldsOf, handBack, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId, toStudentId } from './ids.ts';
import './layer.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';
import { getQuestionsWaiting, getReflectOnFeedback } from '../shared/data-reflect.ts';
import { _classRevisions } from '../shared/data-revisions.ts';
import { getStudentSubmission, peekStudentWork } from '../shared/data-student-work.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import { courseDayOf } from '../shared/data.ts';
import { GradeState } from '../shared/grade-state.ts';
import { GraderQuiz } from '../shared/grader-quiz.ts';
import { GraderWork } from '../shared/grader.ts';
import { QuizPiece } from '../shared/quiz-piece.ts';
import { WritingWork } from '../shared/writing-work.ts';
import { readAssessments } from './assessments.ts';
import { pieceOf } from './piece.ts';
import { loadEveryQuiz } from './quizLoads.ts';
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
/** Whether students hand in work for this piece. */
export const takesWork = kept((classId: ClassId, assessmentId: AssessmentId): boolean =>
  Boolean(GraderWork.workOn(classId, handBack(pieceOf(classId, assessmentId)))),
);
/** Whether work can be sent back for another try. */
export const takesRevisions = kept((classId: ClassId): boolean => Boolean(GraderWork.revisionsOnInClass(classId)));

interface Question {
  readonly studentId: StudentId;
  readonly assessmentId: AssessmentId;
  readonly asked: string;
}

/** The class's own day: an evening in BC is already the next day in the time the server keeps. */
const shortDay = (classId: ClassId, time: unknown): string =>
  textOf(formatShortDate(courseDayOf(classId, textOf(time))));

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
      asked: shortDay(classId, time),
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

function cameIn(classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): CameIn | null {
  const sent: unknown = getStudentSubmission(classId, studentId, assessmentId);
  if (!sent) return null;
  const work = fieldsOf(sent);
  const byTeacher = work['sent_by'] === 'teacher' ? 'teacher' : 'student';
  const photos = listOf(work['files']).length;
  return {
    how: work['on_paper'] ? 'paper' : byTeacher,
    day: shortDay(classId, work['sent_at'] || work['created_at']),
    photos,
    what: textOf(WritingWork.words(work, `${photos} ${photos === 1 ? 'photo' : 'photos'}`, 0)),
  };
}

const cellKey = (studentId: StudentId, assessmentId: AssessmentId): string => `${studentId}|${assessmentId}`;

/** What a class's cells are worked out from besides each student's own marks: all of it, whoever changed it. */
interface CameToClass {
  readonly holds: boolean;
  readonly takesWork: Readonly<Record<AssessmentId, boolean>>;
  readonly work: Readonly<Record<string, CameIn | null>>;
  readonly revisions: Readonly<Record<string, string>>;
  /** Quiz answers still to grade, by student, for each assessment in turn. */
  readonly unassessed: readonly unknown[];
  readonly questions: readonly Question[] | null;
}

const readCameIn = kept((classId: ClassId): CameToClass => {
  const ids = readAssessments(classId).map(({ id }) => id);
  const each = <T>(rows: unknown, find: (studentId: StudentId, assessmentId: AssessmentId) => T) =>
    Object.fromEntries(
      listOf(rows).map(row => {
        const { enrollment_id, assessment_id } = fieldsOf(row);
        const [studentId, assessmentId] = [toStudentId(enrollment_id), toAssessmentId(assessment_id)];
        return [cellKey(studentId, assessmentId), find(studentId, assessmentId)];
      }),
    );
  return {
    holds: holdsGrades(classId),
    takesWork: Object.fromEntries(ids.map(id => [id, takesWork(classId, id)])),
    work: each(fieldsOf(peekStudentWork(classId))['submissions'], (sid, id) => cameIn(classId, sid, id)),
    revisions: each(_classRevisions(classId), (sid, id) => textOf(GraderWork.revisionStateOf(classId, sid, id))),
    unassessed: ids.map(id => [GraderQuiz.work(classId, id)?.waiting, QuizPiece.assessing(classId, id)]),
    questions: readQuestions(classId),
  };
});

/** A name for each different answer of readCameIn, for the reads below to be asked with: a new one has them read again. */
const names = new WeakMap<CameToClass, string>();
let named = 0;
function nameOf(came: CameToClass): string {
  const name = names.get(came) ?? String((named += 1));
  names.set(came, name);
  return name;
}

interface OwnCell {
  readonly cell: CellWaiting;
  /** Counted in To Grade: a group-mate's work, or a quiz's answers, count too. */
  readonly toGrade: boolean;
}

/** Every cell of one student, by assessment. */
const readOwn = keptForStudent(
  (classId: ClassId, studentId: StudentId, _came: string): Readonly<Record<AssessmentId, OwnCell>> => {
    const came = readCameIn(classId);
    const holds = came.holds && everyone(classId).some(({ id }) => id === studentId);
    const ownCell = (id: AssessmentId): OwnCell => {
      const toGrade = GraderWork.workStateOf(classId, id, studentId) === 'tograde';
      const key = cellKey(studentId, id);
      const sent = came.takesWork[id] ? (came.work[key] ?? null) : null;
      const question = came.questions?.find(each => each.studentId === studentId && each.assessmentId === id);
      const cell = {
        draft: holds && GraderWork.draftsIn(classId, id, [studentId]).length > 0,
        toGrade: sent !== null && toGrade,
        revising: came.revisions[key] === 'revising',
        asked: question ? question.asked : null,
        cameIn: sent,
      };
      return { cell, toGrade };
    };
    return Object.fromEntries(readAssessments(classId).map(({ id }) => [id, ownCell(id)]));
  },
);

const ownCells = (classId: ClassId, studentId: StudentId) => readOwn(classId, studentId, nameOf(readCameIn(classId)));

/** Those of `studentIds` with a draft on the work. */
export function draftsAmong(classId: ClassId, assessmentId: AssessmentId, studentIds: readonly StudentId[]) {
  return studentIds.filter(id => ownCells(classId, id)[assessmentId]?.cell.draft);
}

/** Counted over these students and assessments alone: the ones a page is showing. */
export const readWaiting = kept(
  (classId: ClassId, studentIds: readonly StudentId[], assessmentIds: readonly AssessmentId[]): Waiting => {
    const questions = readQuestions(classId);
    const rows = studentIds.map(id => ({ id, cells: ownCells(classId, id) }));
    const those = (id: AssessmentId, isOne: (own: OwnCell) => boolean) =>
      rows.flatMap(({ id: studentId, cells }) => {
        const own = cells[id];
        return own && isOne(own) ? [studentId] : [];
      });
    return {
      toGrade: GraderWork.workOnInClass(classId)
        ? countOf(assessmentIds, id => {
            const students = those(id, own => own.toGrade);
            // Asked about those alone, it still counts a group once.
            return { students, count: students.length && GraderWork.workCounts(classId, id, students).tograde };
          })
        : null,
      toReturn: holdsGrades(classId)
        ? countOf(assessmentIds, id => ({ students: those(id, own => own.cell.draft) }))
        : null,
      questions:
        questions &&
        countOf(assessmentIds, id => ({
          students: studentIds.filter(sid => questions.some(q => q.studentId === sid && q.assessmentId === id)),
        })),
    };
  },
);

/** How many of a quiz's students have an answer to grade, which today's phone leaves to the computer. 0 for other work. */
export const readQuizToGrade = kept((classId: ClassId, assessmentId: AssessmentId): number =>
  GraderQuiz.work(classId, assessmentId) ? GraderWork.workCounts(classId, assessmentId).tograde : 0,
);

const NOTHING: CellWaiting = { draft: false, toGrade: false, revising: false, asked: null, cameIn: null };

export const readCellWaiting = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): CellWaiting =>
    ownCells(classId, studentId)[assessmentId]?.cell ?? NOTHING,
);

/** Those with nothing in on work that takes some, by last name: not one marked Excused, nor one whose group has sent. */
export const readNotIn = kept((classId: ClassId, assessmentId: AssessmentId): readonly StudentId[] =>
  listOf(GraderWork.workCounts(classId, assessmentId).ids['notin']).map(toStudentId),
);

/** Asks the server for quiz answers to grade, which don't come with the class, and counts them as they arrive. For a page
 * that shows the counts, as it opens. It may be asked often: `loadEveryQuiz` keeps the pace. */
export const lookForQuizzes = (classId: ClassId): void =>
  void loadEveryQuiz(classId).catch((error: unknown) => console.warn('quizzes to grade not read:', error));
