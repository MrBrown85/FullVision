// What is saved of one student's report comment, and saving it: the words and their approval, the six work habits, what
// the student is reported on, and attendance. The words and what they were built from are one save.
import { may } from './access.ts';
import { dataVersion, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import { plainText } from './commentShown.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import './layer.ts';
import { passOn } from './passOn.ts';
import {
  getStudentTermRating,
  getTermAttendance,
  loadTermAttendance,
  saveTermAttendance,
  upsertTermRating,
} from '../shared/data-term-ratings.ts';

/** One student's comment in one report. */
export interface CommentPlace {
  readonly classId: ClassId;
  readonly studentId: StudentId;
  readonly report: number;
}

export const BASES = ['grade', 'ie', 'language_goals', 'iep_goals'] as const;
/** What the student is reported on: a letter grade, IE, or goals in place of one. */
export type Basis = 'grade' | 'ie' | 'language_goals' | 'iep_goals';

/** What a comment was built from, kept with it, and what the teacher settled about it. */
export type CommentRecord = Partial<CbMeta> & {
  /** Sentences the teacher put in from the bank, as they read. Generate keeps them. */
  picked?: string[];
  /** How much work was missing when the teacher chose Keep It on the note about habits. */
  habit_note?: number;
};

export interface SavedComment {
  /** Plain text. */
  readonly words: string;
  /** The moment, '' when it isn't approved. */
  readonly approvedAt: string;
  readonly basis: Basis;
  /** YYYY-MM-DD, '' for none. */
  readonly deadline: string;
  readonly habits: Readonly<Record<string, number>>;
  /** The piece the teacher named as the best. */
  readonly piece: AssessmentId | null;
  readonly focus: string;
  readonly record: CommentRecord | null;
}

const isRecord = (value: unknown): value is CommentRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const termOf = (report: number): string => `term-${report}`;

export function readSavedComment({ classId, studentId, report }: CommentPlace): SavedComment {
  const row = fieldsOf(getStudentTermRating(classId, studentId, termOf(report)));
  const [piece] = listOf(row['mentionAssessments']);
  const habits = Object.entries(fieldsOf(row['habits'])).map(([key, value]) => [key, numberOf(value) ?? 0] as const);
  return {
    words: plainText(textOf(row['narrative'])),
    approvedAt: textOf(row['approvedAt']),
    basis: oneOf(row['reportingBasis'], BASES) ?? 'grade',
    deadline: textOf(row['ieDeadline']),
    habits: Object.fromEntries(habits),
    piece: piece ? toAssessmentId(piece) : null,
    focus: textOf(row['focusSectionId']),
    record: isRecord(row['draftMeta']) ? row['draftMeta'] : null,
  };
}

let ofComments = 0;
/** Goes up at every change but a comment's own save, so what rests on the marks isn't worked out again as the teacher
    types. */
export const marksVersion = (): number => dataVersion() - ofComments;

export interface CommentChange {
  /** Different words take the approval off, unless they come with one. */
  readonly words?: string;
  /** '' takes the approval off. */
  readonly approvedAt?: string;
  readonly habits?: Readonly<Record<string, number>>;
  readonly basis?: Basis;
  readonly deadline?: string;
  readonly piece?: AssessmentId;
  readonly record?: CommentRecord;
}

/** Saves only what is given, so a rating made here undoes no comment typed on another device. False when it may not. */
export function saveCommentChange({ classId, studentId, report }: CommentPlace, change: CommentChange): boolean {
  if (!may(classId, 'edit')) return false;
  passOn('saveCommentChange', { classId, studentId, report }, change);
  const { words, approvedAt, habits, basis, deadline, piece, record } = change;
  const before = dataVersion();
  upsertTermRating(classId, studentId, termOf(report), {
    ...(words !== undefined && { narrative: words }),
    ...(approvedAt !== undefined && { approvedAt: approvedAt || null }),
    ...(habits && { habits }),
    ...(basis && { reportingBasis: basis }),
    ...(deadline !== undefined && { ieDeadline: deadline || null }),
    ...(piece && { mentionAssessments: [piece] }),
    ...(record && { draftMeta: record }),
  });
  ofComments += dataVersion() - before;
  return true;
}

/** The year's totals so far, as the teacher copied them. Null is not entered. */
export interface Attendance {
  readonly absences: number | null;
  readonly lates: number | null;
  /** The latest earlier report's, with its report's number. */
  readonly before: {
    readonly absences: number | null;
    readonly lates: number | null;
    readonly absencesIn: number | null;
    readonly latesIn: number | null;
  };
}

export function readAttendance({ classId, studentId, report }: CommentPlace): Attendance {
  const row = fieldsOf(getTermAttendance(classId, studentId, termOf(report)));
  const reportIn = (term: unknown) => numberOf(/\d+$/.exec(textOf(term))?.[0]);
  return {
    absences: numberOf(row['absences']),
    lates: numberOf(row['lates']),
    before: {
      absences: numberOf(row['prevAbsences']),
      lates: numberOf(row['prevLates']),
      absencesIn: reportIn(row['absencesPrevTerm']),
      latesIn: reportIn(row['latesPrevTerm']),
    },
  };
}

/** Both totals are one save. */
export function saveAttendance(place: CommentPlace, absences: number | null, lates: number | null): boolean {
  if (!may(place.classId, 'edit')) return false;
  saveTermAttendance(place.classId, place.studentId, termOf(place.report), absences, lates);
  return true;
}

/** Reads the totals the server has, which don't come with the class. */
export async function loadAttendance(classId: ClassId): Promise<void> {
  if (await loadTermAttendance(classId)) noteChoice();
}
