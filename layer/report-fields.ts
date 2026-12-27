// What is kept for reports, thing by thing, and how each field is read. fields.ts has the rest.
import type { AssessmentId, CopyId, ObservationId, StudentId } from './ids.ts';
import { amount, idOf, idsOf, number, oneOf, text, whole, words } from './reads.ts';

export const REPORT_FIELDS = {
  /** What one student's report says that isn't a mark. `reports.ts` reads it. */
  report: {
    student: idOf<StudentId>(),
    report: number,
    words: text,
    /** When it was approved, and the words that were. */
    approved: whole,
    /** What the comment was built from. */
    record: whole,
    basis: oneOf('grade', 'ie', 'language_goals', 'iep_goals'),
    deadline: words,
    completes: amount,
    ready: amount,
    others: amount,
    part: amount,
    feedback: amount,
    devices: amount,
    absences: amount,
    lates: amount,
    piece: idOf<AssessmentId>(),
    /** The observations its comment quotes. */
    quotes: idsOf<ObservationId>(),
  },
  /** What was printed for one student: a report's pages, or a finished rubric. `printed.ts` reads it. */
  printed: {
    student: idOf<StudentId>(),
    report: amount,
    work: idOf<AssessmentId>(),
    copy: idOf<CopyId>(),
    paper: oneOf('letter', 'legal'),
    sheets: number,
    hash: text,
    printedAt: text,
    /** Only until it is sent. After that the server is asked for them. */
    pages: words,
  },
} as const;

/** Given when the thing is made. The server refuses a change to one after that. */
export const isFixed = (thing: string, part: string): boolean =>
  (thing === 'printed' && part !== 'here') ||
  (thing === 'handin' && part === 'writing') ||
  (thing === 'try' && ['here', 'student', 'work', 'place'].includes(part));
