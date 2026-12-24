// Work a teacher adds for many students at once: who it can be added for, what each has in, and whose name a file
// has. Nothing here saves or sends: sendWork.ts does, with the pages workPages.ts makes.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { isDibelsScored } from '../shared/constants.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { getStudents } from '../shared/data-roster.ts';
import { groupGradingUnits } from '../shared/data-scoring.ts';
import {
  _workOnServer,
  _workRead,
  _workUploads,
  getStudentSubmission,
  refreshStudentWork,
  STUDENT_WORK_MAX_PAGES,
} from '../shared/data-student-work.ts';
import { _isUuid } from '../shared/data-utilities.ts';
import { NameMatch } from '../shared/name-match.ts';
import { pieceOf } from './piece.ts';
import { readStudents } from './students.ts';

/** The most pages one piece of work can have. */
export const MOST_PAGES = STUDENT_WORK_MAX_PAGES;

/** What a student has in. */
export interface WorkIn {
  readonly isOnPaper: boolean;
  readonly photos: number;
  /** Of those, the ones the student handed in. */
  readonly ownPhotos: number;
  readonly links: number;
  /** "Oct 30", '' when not known. */
  readonly day: string;
  /** Differs once the work does: handed in again, or with more pages. '' while the teacher's own is still going up. */
  readonly seen: string;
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

const isGoingUp = (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): boolean =>
  Object.values(_workUploads()).some(
    ({ cid, sid, aid }) => cid === classId && sid === studentId && aid === assessmentId,
  );

export function readWorkIn(classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): WorkIn | null {
  const sent: unknown = getStudentSubmission(classId, studentId, assessmentId);
  if (!sent) return null;
  const work = fieldsOf(sent);
  const [id, files, links] = [textOf(work['id']), listOf(work['files']).map(fieldsOf), listOf(work['links'])];
  const isSettled = inDemoMode() || (_isUuid(id) && !isGoingUp(classId, studentId, assessmentId));
  return {
    isOnPaper: Boolean(work['on_paper']),
    photos: files.length,
    ownPhotos: files.filter(file => file['added_by'] !== 'teacher').length,
    links: links.length,
    day: dayOf(textOf(work['sent_at'] || work['created_at'])),
    seen: isSettled ? JSON.stringify([id, work['version'], files.map(file => file['id']), links.length]) : '',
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
    .map(({ id, name, shortName }) => ({
      studentId: id,
      name,
      shortName,
      work: readWorkIn(classId, id, assessmentId),
    }));
});

/** Whether what the class has in has come from the server. It comes after the class itself, and none of it is kept on the
 * device: only `here` may say a student has nothing in. */
export type WorkInState = 'coming' | 'here' | 'failed';

export function readWorkInState(classId: ClassId): WorkInState {
  // A class the server doesn't have yet can have no work there.
  if (inDemoMode() || !_isUuid(classId)) return 'here';
  if (!_workOnServer(classId)) return 'failed';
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

/** close: a letter or two off, only part of it fits, another student's name is in it too, or it could be a date. none: no name in it, nobody
 * here has it, or the student it names isn't on the page. */
type MatchDoubt = 'spelling' | 'part' | 'other' | 'date' | 'no_name' | 'unknown' | 'not_listed';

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

const MONTH =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DAY = '(?:(?:0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?|20\\d\\d)';
const GAP = '[\\s._,-]*(?:of[\\s._,-]+)?';
/** "May 12", "4th of June", "Mar-3-2026". Not "May (1)", which a browser calls a second copy. */
const DATE = new RegExp(`(?<![a-z])(?:(?<!\\d)${DAY}${GAP}${MONTH}(?![a-z])|${MONTH}${GAP}${DAY}(?![a-z\\d]))`, 'gi');
const withoutDates = (fileName: string): string => fileName.replace(/([a-z])([A-Z])/g, '$1 $2').replace(DATE, ' ');

/** Today's app takes "May 12.pdf" for a student called May. Here it is certain only if it still is with the date gone. */
function matchName(fileName: string, students: unknown[]): ReturnType<typeof NameMatch.match> {
  const found = NameMatch.match(fileName, students);
  if (found.kind !== 'one' || NameMatch.match(withoutDates(fileName), students).kind === 'one') return found;
  return { kind: 'close', sid: found.sid, why: 'date' };
}

/** Read against the whole of each class, so a student who isn't on the page is never taken for a classmate. The name goes
 * nowhere. */
export function matchFileName(classIds: readonly ClassId[], fileName: string): FileMatch {
  const found = matchName(
    fileName,
    classIds.flatMap(id => listOf(getStudents(id))),
  );
  const studentIds = ('sids' in found ? found.sids : 'sid' in found ? [found.sid] : []).map(toStudentId);
  return {
    kind: found.kind,
    studentIds,
    word: ('word' in found && found.word) || '',
    doubt: 'why' in found ? oneOf(found.why, DOUBTS) : null,
    count: studentIds.length,
  };
}

const DOUBTS: readonly MatchDoubt[] = ['spelling', 'part', 'other', 'date', 'no_name', 'unknown'];

/** For a sort: "Page 2" before "Page 10". */
export const compareFileNames = (a: string, b: string): number => NameMatch.compare(a, b);

/** Small letters with no accents, to find a name by. */
export const plainName = (name: string): string => NameMatch.plain(name).toLowerCase();
