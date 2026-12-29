// What Add Work reads out of a file's name, and how it says when work came in. It asks nothing of either data layer.
import { oneOf } from './check.ts';
import type { StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import { NameMatch } from '../shared/name-match.ts';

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

/** Whether what the class has in has come from the server. It comes after the class itself, and none of it is kept on the
 * device: only `here` may say a student has nothing in. */
export type WorkInState = 'coming' | 'here' | 'failed';

/** As today's page has it, by this device's own clock (teacher/add-work-class.ts, `_day`). */
export function dayOf(time: string): string {
  const day = new Date(time.length <= 10 ? `${time}T00:00:00` : time);
  return Number.isNaN(day.getTime()) ? '' : day.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
}

/** "Oct 30, 8:41 pm", by this device's own clock, as the phone app has it. */
export function whenCame(time: string): string {
  const came = new Date(time);
  if (Number.isNaN(came.getTime())) return '';
  const [hours, minutes] = [came.getHours(), String(came.getMinutes()).padStart(2, '0')];
  return `${formatShortDate(came)}, ${hours % 12 || 12}:${minutes} ${hours < 12 ? 'am' : 'pm'}`;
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
export function matchAmong(fileName: string, students: readonly unknown[]): FileMatch {
  const found = matchName(fileName, [...students]);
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
