// Work a teacher adds for many students at once: who it can be added for, what each has in, whose name a file has, and a
// file made into pages. Nothing here saves or sends.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import {
  _workOnServer,
  _workRead,
  getStudents,
  getStudentSubmission,
  groupGradingUnits,
  isDibelsScored,
  loadAddWorkFiles,
  NameMatch,
  refreshStudentWork,
  STUDENT_WORK_MAX_PAGES,
} from './layer.ts';
import { pieceOf } from './piece.ts';
import { readStudents } from './students.ts';

/** The most pages one piece of work can have. */
export const MOST_PAGES = STUDENT_WORK_MAX_PAGES;

/** What a student has in. */
export interface WorkIn {
  readonly isOnPaper: boolean;
  readonly photos: number;
  readonly links: number;
  /** "Oct 30", '' when not known. */
  readonly day: string;
}

/** A student work can be added for. */
export interface Receiver {
  readonly studentId: StudentId;
  readonly name: string;
  readonly shortName: string;
  readonly work: WorkIn | null;
}

/** As today's page has it, by this device's own clock (teacher/add-work-class.ts, `_day`). */
function dayOf(time: string): string {
  const day = new Date(time.length <= 10 ? `${time}T00:00:00` : time);
  return Number.isNaN(day.getTime()) ? '' : day.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
}

function workIn(classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): WorkIn | null {
  const sent: unknown = getStudentSubmission(classId, studentId, assessmentId);
  if (!sent) return null;
  const work = fieldsOf(sent);
  return {
    isOnPaper: Boolean(work['on_paper']),
    photos: listOf(work['files']).length,
    links: listOf(work['links']).length,
    day: dayOf(textOf(work['sent_at'] || work['created_at'])),
  };
}

/** By last name. A student graded with a pair or a group is left out. Null for an assessment that takes no work here: a
 * draft, a reading benchmark, or one that isn't in the class. */
export const readReceivers = kept((classId: ClassId, assessmentId: AssessmentId): readonly Receiver[] | null => {
  const piece = pieceOf(classId, assessmentId);
  if (!piece || isDibelsScored(piece)) return null;
  const students = readStudents(classId, 'lastName');
  const units = groupGradingUnits(
    classId,
    piece,
    students.map(({ id }) => id),
  );
  const together = new Set<string>(units?.flatMap(unit => unit.linked ?? []));
  return students
    .filter(({ id }) => !together.has(id))
    .map(({ id, name, shortName }) => ({ studentId: id, name, shortName, work: workIn(classId, id, assessmentId) }));
});

/** Whether what the class has in has come from the server. It comes after the class itself, and none of it is kept on the
 * device: only `here` may say a student has nothing in. */
export type WorkInState = 'coming' | 'here' | 'failed';

export function readWorkInState(classId: ClassId): WorkInState {
  if (!_workOnServer(classId)) return 'here';
  const read = _workRead[classId];
  // Not asked for yet: the page asks as it opens.
  if (!read) return 'coming';
  const { at, running } = fieldsOf(read);
  if (at) return 'here';
  return running ? 'coming' : 'failed';
}

/** Asks the server for it, and joins a read already on its way. */
export async function lookForWorkIn(classId: ClassId): Promise<void> {
  const read = refreshStudentWork(classId);
  noteChoice();
  await read;
  noteChoice();
}

/** one: certain. close: one student, in doubt. many: two or more fit. */
type MatchKind = 'one' | 'close' | 'many' | 'none';

/** close: a letter or two off, only part of it fits, or another student's name is in it too. none: no name in it, nobody
 * here has it, or the student it names isn't on the page. */
type MatchDoubt = 'spelling' | 'part' | 'other' | 'no_name' | 'unknown' | 'not_listed';

/** Who a file is named for. */
export interface FileMatch {
  readonly kind: MatchKind;
  readonly studentIds: readonly StudentId[];
  /** The name they share, or the word that doesn't fit, as it is written. */
  readonly word: string;
  readonly doubt: MatchDoubt | null;
  /** How many fit, on the page or not. */
  readonly count: number;
}

/** Read against the whole class, so a student who isn't on the page is never taken for a classmate. The name goes
 * nowhere. */
export function matchFileName(classId: ClassId, fileName: string): FileMatch {
  const found = NameMatch.match(fileName, [...listOf(getStudents(classId))]);
  const studentIds = ('sids' in found ? found.sids : 'sid' in found ? [found.sid] : []).map(toStudentId);
  return {
    kind: found.kind,
    studentIds,
    word: ('word' in found && found.word) || '',
    doubt: 'why' in found ? oneOf(found.why, DOUBTS) : null,
    count: studentIds.length,
  };
}

const DOUBTS: readonly MatchDoubt[] = ['spelling', 'part', 'other', 'no_name', 'unknown'];

/** For a sort: "Page 2" before "Page 10". */
export const compareFileNames = (a: string, b: string): number => NameMatch.compare(a, b);

/** Small letters with no accents, to find a name by. */
export const plainName = (name: string): string => NameMatch.plain(name).toLowerCase();

/** A file as pages of work. */
export interface PagesMade {
  readonly pages: number;
  /** The first page, small. */
  readonly picture: Blob | null;
  /** Why it can't be used, '' when it can. */
  readonly refusal: string;
}

const UNREADABLE = "That file couldn't be used. Try another photo.";

/** The pages stay in this browser. */
export async function makePages(file: File): Promise<PagesMade> {
  try {
    const { AddWorkFiles } = await loadAddWorkFiles();
    const made = fieldsOf(await AddWorkFiles.prepare([file]));
    const pages = listOf(made['pages']);
    const refusal = textOf(made['said']) || (pages.length ? '' : UNREADABLE);
    if (refusal) return { pages: 0, picture: null, refusal };
    const picture = fieldsOf(pages[0])['thumb'];
    return { pages: pages.length, picture: picture instanceof Blob ? picture : null, refusal };
  } catch {
    return { pages: 0, picture: null, refusal: UNREADABLE };
  }
}
