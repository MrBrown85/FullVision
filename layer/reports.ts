// What a student's report says that isn't a mark: the comment, how they work, what they are reported on and attendance.
// Each is kept by itself, so two devices that changed different ones both keep their change.
import type { Changes } from './changes.ts';
import type { Json } from './change.ts';
import type { Fields } from './fields.ts';
import type { AssessmentId, ClassId, ReportId, StudentId } from './ids.ts';
import { text } from './reads.ts';
import { editsOf, fieldsIn } from './things.ts';
import type { Things } from './things.ts';

const HABITS = ['completes', 'ready', 'others', 'part', 'feedback', 'devices'] as const;
/** 1 Rarely to 4 Consistently, 5 Not Seen, or null. */
type Habits = Readonly<Record<(typeof HABITS)[number], number | null>>;

/** One student's report. Report N goes home at the end of the class's term N. */
interface Place {
  readonly student: StudentId;
  /** 1 to 6. */
  readonly report: number;
}

type Row = Fields<'report'>;
interface Said extends Pick<Row, 'words' | 'record' | 'basis' | 'deadline' | 'absences' | 'lates' | 'quotes'> {
  readonly habits: Habits;
  /** The work the teacher named as the best. */
  readonly piece: AssessmentId | null;
}
interface Report extends Said {
  readonly report: number;
  /** Null: not approved. The approval is of the words that were read, so others need a new one. An IE has to say when it
      becomes a grade. */
  readonly approvedAt: string | null;
}

/** Only what is given is saved. */
interface ReportChange extends Partial<Omit<Said, 'habits' | 'record'>> {
  readonly habits?: Partial<Habits>;
  readonly record?: { readonly [key: string]: Json } | null;
  readonly isApproved?: boolean;
  /** When, for an approval that is put back. Left out: now. */
  readonly approvedAt?: string;
}

interface Reports {
  /** Blank when nothing was ever put on it. */
  read(classId: ClassId, place: Place): Report;
  /** Those of a student's with anything on them, the first report first. */
  of(classId: ClassId, student: StudentId): readonly Report[];
  /** Different words take the approval off, unless they come with one. */
  save(classId: ClassId, place: Place, change: ReportChange): string;
}

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
  readonly now: () => Date;
}

/** The student's own id with one digit changed: the one that is 4 in every id made at random. So every device gives a
    report the same id, and no other thing has it. */
export const reportIdOf = ({ student, report }: Place): ReportId =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a report
  `${student.slice(0, 14)}${(9 + report).toString(16)}${student.slice(15)}` as ReportId;

function read({
  words,
  record,
  basis,
  deadline,
  absences,
  lates,
  piece,
  quotes,
  report,
  approved,
  ...row
}: Row): Report {
  const isApproved = approved !== null && approved.words === words && (basis !== 'ie' || deadline !== null);
  const { completes, ready, others, part, feedback, devices } = row;
  const habits = { completes, ready, others, part, feedback, devices };
  const approvedAt = isApproved ? text(approved.at) : null;
  return { report, words, record, basis, deadline, absences, lates, piece, quotes, habits, approvedAt };
}

export function openReports({ changes, things, now }: Needs): Reports {
  const rowOf = (classId: ClassId, place: Place): Row =>
    things.read(classId, 'report', reportIdOf(place)) ?? {
      ...fieldsIn('report', { parts: {}, returned: {} }),
      ...place,
    };

  /** What becomes of the approval. Undefined: nothing. */
  function approvalOf(row: Row, { words = row.words, isApproved, approvedAt }: ReportChange) {
    if (row.approved?.words === words && isApproved !== false) return undefined;
    if (isApproved) return { at: approvedAt ?? now().toISOString(), words };
    return row.approved ? null : undefined;
  }

  return {
    read: (classId, place) => read(rowOf(classId, place)),
    of: (classId, student) =>
      things
        .list(classId, 'report')
        .filter(row => row.student === student)
        .map(read)
        .sort((one, other) => one.report - other.report),
    save(classId, place, change) {
      const { habits, isApproved, approvedAt: _when, words, ...said } = change;
      const row = rowOf(classId, place);
      const approved = approvalOf(row, change);
      // Approving types nothing: words from another device, not here yet, are not replaced by the ones that were read.
      const isTyped = words !== undefined && !(isApproved && words === row.words);
      // Whose it is goes with every change: were the first one undone, the report would go, and the rest with it.
      const made = { here: true, student: place.student, report: place.report };
      return changes.add(
        classId,
        editsOf('report', reportIdOf(place), { ...made, ...said, ...(isTyped && { words }), ...habits, approved }),
      );
    },
  };
}
