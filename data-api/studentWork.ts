// What one student handed in on one piece of work: its pages, its writing and its note. It comes with the class, so with
// the class here nothing more is on its way. A picture opens only for the student it belongs to, asked again once it
// arrives.
import type { Cell } from './marks.ts';
import { formatShortDate } from '../shared/names-and-dates.ts';
import { kept } from './changes.ts';
import { clockOf } from './classClock.ts';
import type { AssessmentId, ClassId, PageId, StudentId, HandInId } from './ids.ts';
import { toPageId } from './ids.ts';
import { isHere } from './open.ts';
import { layer } from './parts.ts';
import { recordingIn } from './recorded.ts';
import { sendNow } from './sending.ts';
import type { Handin, WorkCell } from './sentWork.ts';
import { againOf, isTogether, pagesOf, sentOf } from './sentWork.ts';
import { takesWork } from './waiting.ts';
import { keptIn, linksIn, wordsOf } from './whatCame.ts';
import type { KeptWorkFile, WorkLink } from './workFiles.ts';

/** A photo, or a page of a file. */
interface WorkPage {
  readonly id: PageId;
  /** Its width over its height. Null when it isn't known. */
  readonly shape: number | null;
}

/** One student's typed writing, which openWriting opens. */
interface WorkWriting {
  readonly id: HandInId;
  readonly studentId: StudentId;
}

export interface HandIn {
  readonly how: 'paper' | 'teacher' | 'student';
  /** Work the whole group is graded on, whoever sent it. */
  readonly forGroup: boolean;
  /** Who sent it. For a group, whoever was first. */
  readonly senderId: StudentId;
  /** The second try, after a grade was returned. */
  readonly isRevision: boolean;
  /** "Oct 30" and "8:41 pm", where the class is. '' when it isn't known. */
  readonly day: string;
  readonly time: string;
  readonly isAfterDue: boolean;
  /** "2 photos", "Writing · 1 photo". '' for none of these. */
  readonly what: string;
  readonly pages: readonly WorkPage[];
  readonly writings: readonly WorkWriting[];
  readonly note: string;
  readonly noteBy: StudentId | null;
  /** Files read in an app of their own. */
  readonly files: readonly KeptWorkFile[];
  readonly links: readonly WorkLink[];
}

/** ready: the class's list of work has come since the app was opened, so with nothing sent nothing was in by then. It stays
    ready when a later look for it fails, as in today's Grader. The list is not kept on the device: without the internet
    it may never come. */
export type StudentWorkLoad = 'ready' | 'reading' | 'failed';

export interface StudentWork {
  readonly load: StudentWorkLoad;
  /** The newest hand-in. */
  readonly sent: HandIn | null;
  /** The first try, to look back at, while a second is in. */
  readonly first: HandIn | null;
  /** Days past the due day, today. 0 when it isn't due yet, or has no due day. */
  readonly daysLate: number;
  /** "Oct 30", or ''. */
  readonly due: string;
  /** A recording, or a link in place of one, is in (recordings.ts). */
  readonly hasRecording: boolean;
  /** Students may send one. */
  readonly takesRecording: boolean;
  /** One hand-in is the whole group's. */
  readonly isTogether: boolean;
}

/** A page whole, or small, which comes sooner. */
export type PictureSize = 'page' | 'thumb';

/** The list of work didn't come. It is part of the class. */
export const didWorkFail = (_classId: ClassId): boolean => false;

export const isListHere = (classId: ClassId): boolean => isHere(classId);

/** Asks the server for the class's work. Done once it has answered, or hasn't: never fails. */
export const lookAgain = (_classId: ClassId): Promise<void> => sendNow().catch(() => undefined);

/** For the Grader, as it opens, and for Try Again. */
export function lookForHandIns(classId: ClassId): void {
  lookAgain(classId).catch(reportError);
}

function shapeOf({ width, height }: Handin['files'][number]): number | null {
  return width && height ? width / height : null;
}

/** When it came, by the class's clock: a day to compare, and "8:41 pm". */
function whenAt(classId: ClassId, at: string | null) {
  if (!at) return { day: '', time: '' };
  const clock = clockOf(classId);
  const moment = new Date(at);
  return { day: clock.day.format(moment), time: clock.plainTime.format(moment).toLowerCase() };
}

function howOf(parts: readonly Handin[]): HandIn['how'] {
  if (parts.every(({ onPaper }) => onPaper)) return 'paper';
  return parts[0]?.isByStudent ? 'student' : 'teacher';
}

function handInOf(cell: WorkCell, dueDay: string, isFirst = false): HandIn | null {
  const parts = sentOf(cell, isFirst);
  const [first] = parts;
  if (!first?.student) return null;
  const { day, time } = whenAt(cell.classId, first.at);
  const noted = parts.find(({ note }) => note);
  return {
    how: howOf(parts),
    forGroup: isTogether(cell),
    senderId: first.student,
    isRevision: againOf(cell)?.second?.id === first.id,
    day: day && formatShortDate(day),
    time,
    isAfterDue: dueDay !== '' && day > dueDay,
    what: wordsOf(parts).join(' · '),
    pages: pagesOf(cell, isFirst).map(file => ({ id: toPageId(file.id), shape: shapeOf(file) })),
    writings: parts.flatMap(({ id, writing, student }) => (writing && student ? [{ id, studentId: student }] : [])),
    note: noted?.note ?? '',
    noteBy: noted?.student ?? null,
    files: keptIn(parts),
    links: linksIn(parts),
  };
}

/** Whether anyone's work is in on the piece: a student's from before it took none, or what a teacher added. */
const isAnyIn = kept((classId: ClassId, assessmentId: AssessmentId): boolean =>
  layer()
    .things.list(classId, 'handin')
    .some(({ work }) => work === assessmentId),
);

const DAY = 86_400_000;

/** Null where the Grader shows no work: a reading benchmark, or a piece that takes none and has none in. */
function workOn(cell: WorkCell): StudentWork | null {
  const { classId, assessmentId } = cell;
  const work = layer().work.read(classId, assessmentId);
  if (!work || work.isDraft || work.scoring === 'reading') return null;
  if (!takesWork(classId, assessmentId) && !isAnyIn(classId, assessmentId)) return null;
  const due = work.due ?? '';
  const past = due ? Math.round((Date.parse(layer().today(classId)) - Date.parse(due)) / DAY) : 0;
  return {
    load: 'ready',
    sent: handInOf(cell, due),
    first: handInOf(cell, due, true),
    daysLate: Math.max(0, past),
    due: due && formatShortDate(due),
    hasRecording: recordingIn(cell) !== null,
    takesRecording: work.takes.includes('recording') || work.takes.includes('link'),
    isTogether: isTogether(cell),
  };
}

export const readStudentWork = kept((classId: ClassId, studentId: StudentId, assessmentId: AssessmentId) =>
  workOn({ classId, studentId, assessmentId }),
);

/** One student's own alone, where a group hands in once. */
export const readOwnWork = kept((classId: ClassId, studentId: StudentId, assessmentId: AssessmentId) =>
  workOn({ classId, studentId, assessmentId, isOwn: true }),
);

/** The page, if it is among what this student is graded on now. */
export const pageFor = (cell: Cell, pageId: PageId) =>
  [...pagesOf(cell), ...pagesOf(cell, true)].find(({ id }) => toPageId(id) === pageId) ?? null;

/** An address to show a page's picture from, whole or small, until letGo. Null when it can't be had, or when by the time
    it comes it is no longer this student's. */
export async function openPicture(cell: Cell, pageId: PageId, size: PictureSize): Promise<string | null> {
  const file = pageFor(cell, pageId);
  if (!file) return null;
  const isSmall = size === 'thumb' && file.smallBytes !== null;
  const picture = await layer()
    .files.open(cell.classId, file, isSmall ? 'small' : 'whole')
    .catch(() => null);
  return picture && pageFor(cell, pageId) ? URL.createObjectURL(picture) : null;
}

/** Lets a picture out of memory. */
export const letGo = (address: string): void => URL.revokeObjectURL(address);
