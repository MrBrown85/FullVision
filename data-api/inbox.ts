// The Dashboard's Inbox: the work waiting, in a stack for each assessment, and who it is from.
import { kept } from './changes.ts';
import { clockOf } from './classClock.ts';
import { gradedWith } from './groups.ts';
import type { AssessmentId, ClassId, StudentId, PageId } from './ids.ts';
import { takingNow } from './lateWork.ts';
import { layer } from './parts.ts';
import { readStudents } from './students.ts';
import { holdsGrades, takesWork } from './waiting.ts';
import { pagesIn } from './whatCame.ts';
import { classCounts, countsOn, ownSent } from './workCounts.ts';
import { millisOf, sheetOf, stacksIn } from './workStacks.ts';

/** What a sheet shows: a page's picture, that it came on paper, a recording's sound, or plain lines. */
export interface WorkSheet {
  readonly kind: 'page' | 'paper' | 'recording' | 'none';
  readonly studentId: StudentId;
  readonly pageId: PageId | null;
}

interface QuizWaiting {
  /** Answers still to assess. With none, the levels wait to be confirmed. */
  readonly toAssess: number;
}

/** One assessment's work to grade. */
export interface WorkStack {
  readonly assessmentId: AssessmentId;
  readonly title: string;
  /** A pair or group once. */
  readonly toGrade: number;
  /** Who to grade, in the order their work was sent. */
  readonly studentIds: readonly StudentId[];
  readonly isLate: boolean;
  /** When a student last sent any of it, in milliseconds. 0 when none is a student's own sending. */
  readonly newest: number;
  /** When the oldest of it was sent. Null when that isn't known. */
  readonly since: number | null;
  /** The newest of it. */
  readonly top: WorkSheet;
  /** Minutes of listening. 0 for work that isn't recorded. */
  readonly minutes: number;
  readonly quiz: QuizWaiting | null;
}

/** Grades waiting to be returned. */
export interface ReturnPile {
  readonly assessmentId: AssessmentId;
  readonly title: string;
  readonly toReturn: number;
  /** Whose, in the class list's order. */
  readonly studentIds: readonly StudentId[];
  readonly isQuiz: boolean;
}

/** An assessment still taking work, and how many have sent none. */
export interface Taking {
  readonly assessmentId: AssessmentId;
  readonly title: string;
  readonly notIn: number;
  /** The day it was assigned and is due, YYYY-MM-DD, and the last day it takes work. '' for none. */
  readonly assigned: string;
  readonly due: string;
  readonly closes: string;
}

export interface Inbox {
  readonly stacks: readonly WorkStack[];
  readonly piles: readonly ReturnPile[];
  /** The one assigned last first. */
  readonly taking: readonly Taking[];
}

/** One piece of work in an open stack: a student's, or a pair's or group's. */
interface PieceIn {
  readonly studentId: StudentId;
  /** Whoever sent it first. */
  readonly members: readonly StudentId[];
  readonly sheet: WorkSheet;
  readonly pages: number;
  /** "Thu 1:05 pm", or "Nov 3, 1:05 pm" once it is six days old. '' when it isn't known. */
  readonly sent: string;
  readonly isLate: boolean;
}

export interface OpenStack {
  /** The oldest first. */
  readonly pieces: readonly PieceIn[];
  /** By last name. */
  readonly notIn: readonly StudentId[];
}

function takingOf(classId: ClassId, { id, notIn }: ReturnType<typeof classCounts>[number]): readonly Taking[] {
  const work = layer().work.read(classId, id);
  if (!work || !takesWork(classId, id)) return [];
  const { isOpen, closes } = takingNow(classId, id);
  if (!isOpen || work.assigned > layer().today(classId)) return [];
  const { title, assigned, due } = work;
  return [{ assessmentId: id, title: title || 'Untitled', notIn: notIn.length, assigned, due: due ?? '', closes }];
}

export const readInbox = kept((classId: ClassId): Inbox => {
  const all = classCounts(classId);
  const isHeld = holdsGrades(classId);
  return {
    stacks: stacksIn(classId),
    piles: all.flatMap(({ id, title, toReturn, drafts, isQuiz }) =>
      isHeld && toReturn ? [{ assessmentId: id, title, toReturn, studentIds: drafts, isQuiz }] : [],
    ),
    taking: all
      .flatMap(counts => takingOf(classId, counts))
      .reverse()
      .sort((a, b) => b.assigned.localeCompare(a.assigned)),
  };
});

const SIX_DAYS = 6 * 86_400_000;

/** By the class's own clock. */
function whenWords(classId: ClassId, at: number, now: number): string {
  if (!at) return '';
  const { timeZone } = clockOf(classId).day.resolvedOptions();
  const words = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-US', { ...options, timeZone }).format(at);
  const time = words({ hour: 'numeric', minute: '2-digit' }).toLowerCase();
  return now - at > SIX_DAYS
    ? `${words({ month: 'short', day: 'numeric' })}, ${time}`
    : `${words({ weekday: 'short' })} ${time}`;
}

/** A student's, or with everyone still graded with them who waits too. */
function pieceIn(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentId: StudentId,
  waiting: readonly StudentId[],
): PieceIn {
  const members = gradedWith({ classId, studentId, assessmentId }).filter(id => waiting.includes(id));
  const sent = members
    .flatMap(id => ownSent(classId, assessmentId, id) ?? [])
    .sort((one, other) => millisOf(one) - millisOf(other));
  const [first = null] = sent;
  const sender = first?.student ?? studentId;
  return {
    studentId,
    members: [sender, ...members.filter(id => id !== sender)],
    sheet: sheetOf(classId, assessmentId, sender, first),
    pages: first ? pagesIn(first).length : 0,
    sent: first ? whenWords(classId, millisOf(first), Date.now()) : '',
    isLate: sent.some(({ isLate }) => isLate),
  };
}

export const readOpenStack = kept((classId: ClassId, assessmentId: AssessmentId): OpenStack => {
  const { waiting, notIn } = countsOn(classId, assessmentId);
  const pieces: PieceIn[] = [];
  for (const id of waiting)
    if (!pieces.some(({ members }) => members.includes(id))) pieces.push(pieceIn(classId, assessmentId, id, waiting));
  return { pieces, notIn: readStudents(classId, 'lastName').flatMap(({ id }) => (notIn.includes(id) ? [id] : [])) };
});
