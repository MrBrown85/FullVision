// Everything Write Comments shows of a class, read at one moment.
import { firstIdOf, readClassState } from '../../../data-api/classes.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { studentIdNow, toStudentId } from '../../../data-api/ids.ts';
import type { Report, StudentComment } from '../../../data-api/reportComments.ts';
import {
  readComments,
  readHasCourses,
  readLastStudent,
  readReports,
  readReportShown,
  readSupports,
} from '../../../data-api/reportComments.ts';
import { readReportRoster } from '../../../data-api/reportRoster.ts';
import type { Student } from '../../../data-api/students.ts';
import type { ReadyCount } from './comments.ts';
import { noteOf, readyOf } from './comments.ts';
import type { NothingToRead } from './empty.ts';
import { emptyOf, NO_STUDENTS, NOT_FOUND } from './empty.ts';

/** Read from the door, or from a test's stand-in for it. */
const DOOR = {
  readClassState,
  readHasCourses,
  readReportRoster,
  readLastStudent,
  readReports,
  readReportShown,
  readComments,
  readSupports,
};
export type Reads = typeof DOOR;

interface CommentStudent extends CommentsBeside {
  readonly student: Student;
  readonly comment: StudentComment;
  /** "she/her", "ELL", "IEP" */
  readonly facts: readonly string[];
}

export interface WriteCommentsPage {
  /** Two or more courses: today's page has these until the owner says how each is reported. */
  readonly hasCourses: boolean;
  readonly reports: readonly Report[];
  readonly report: number;
  /** Null until the class is known to be whole: a count of what is here so far would be wrong. */
  readonly ready: ReadyCount | null;
  readonly shown: CommentStudent | null;
  /** Whether the address may follow what is shown. Never from a student who can't be found: the next would open. */
  readonly isSettled: boolean;
  /** The student asked for is known not to be in the class, or not any more: the list is opened to choose another. */
  readonly isMissing: boolean;
  /** In place of a student: why there is none, or what stands for a comment not known. */
  readonly empty: NothingToRead;
}

interface CommentsBeside {
  /** Whose comment ↑ opens, null for nobody. */
  readonly above: StudentId | null;
  /** Whose comment ↓ opens. Past the last, null, is Print Reports. */
  readonly below: StudentId | null;
}

/** The students each side of one, passing over those a filter hides. */
export function besideOf(
  students: readonly Student[],
  at: number,
  isIn: (student: StudentId) => boolean = () => true,
): CommentsBeside {
  const near = (side: readonly Student[]) => side.find(({ id }) => isIn(id))?.id ?? null;
  return { above: near(students.slice(0, at).reverse()), below: near(students.slice(at + 1)) };
}

/** The student an address names, '' for none. A class just opened may still have the last one's address, which names
    nobody here. One just made keeps its own, though the server has given it another id since. */
export const studentAsked = (classId: ClassId, course: string, student: string): string =>
  !course || course === classId || course === firstIdOf(classId) ? student : '';

/** `asked`: `studentAsked`. */
export function readWriteComments(classId: ClassId, asked: string, door: Reads = DOOR): WriteCommentsPage {
  const state = door.readClassState(classId);
  const isKnown = state === 'here' || state === 'offline';
  const report = door.readReportShown(classId);
  const students = door.readReportRoster(classId, report);
  const wanted = asked || door.readLastStudent(classId);
  const id = wanted && studentIdNow(toStudentId(wanted));
  // Nobody else opens in place of the one asked for. The first may stand in for the last one open, once it is known gone.
  const mayBeFirst = !asked && (isKnown || (!wanted && state !== 'coming'));
  const at = students.findIndex(each => each.id === id);
  const place = at < 0 && mayBeFirst ? 0 : at;
  const student = students[place];
  const isMissing = isKnown && !student && students.length > 0;
  const comments = door.readComments(classId, report);
  const comment = student && comments.find(({ studentId }) => studentId === student.id);
  return {
    hasCourses: door.readHasCourses(classId),
    reports: door.readReports(classId),
    report,
    ready: isKnown && comments.length ? readyOf(comments) : null,
    shown:
      student && comment
        ? {
            student,
            comment,
            facts: [student.pronouns, ...door.readSupports(classId, student.id)].filter(Boolean),
            ...besideOf(students, place),
          }
        : null,
    isSettled: student !== undefined || (isKnown && !asked),
    isMissing,
    empty: emptyOf(state, isMissing ? NOT_FOUND : NO_STUDENTS),
  };
}

interface StudentNote {
  readonly studentId: StudentId;
  /** "Needs Approval", or ''. */
  readonly words: string;
  /** Approved. */
  readonly isReady: boolean;
}

/** Where each student's comment stands, for the student list on the Mac. Null for a class with two or more courses, which
    this page doesn't show. */
export const readStudentNotes = (classId: ClassId): readonly StudentNote[] | null =>
  readHasCourses(classId)
    ? null
    : readComments(classId, readReportShown(classId)).map(comment => ({
        studentId: comment.studentId,
        ...noteOf(comment),
      }));
