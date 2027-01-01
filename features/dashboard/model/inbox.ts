// The Dashboard's Inbox: the stacks to grade, the piles to return, what students ask, and what to do with nothing waiting.
import type { GroupsAsking, StudentQuestion } from '../../../data-api/asking.ts';
import { readEveryQuestion, readGroupsAsking } from '../../../data-api/asking.ts';
import { kept } from '../../../data-api/changes.ts';
import { readClassChoice } from '../../../data-api/dashboardChoices.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { ReturnPile, WorkSheet, WorkStack, Taking } from '../../../data-api/inbox.ts';
import { readInbox, readOpenStack } from '../../../data-api/inbox.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import { readDueWork } from '../../../data-api/recentWork.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { GradingStart, WorkLoad } from '../../../data-api/work.ts';
import { readWorkLoad } from '../../../data-api/work.ts';
import { LABELS } from './labels.ts';
import { dueDay } from './recent.ts';
import type { StacksFit } from './rowFit.ts';
import { shortNameOf } from './students.ts';

export interface StackShown {
  readonly assessmentId: AssessmentId;
  readonly title: string;
  readonly count: number;
  /** Sheets behind the top one, four at most. */
  readonly behind: number;
  readonly isLate: boolean;
  readonly isNew: boolean;
  readonly isQuiz: boolean;
  readonly sheet: WorkSheet;
  /** On a sheet with no picture: whose work it is. */
  readonly name: string;
  /** "About 3 Min", "5 to Assess" or "Ready to Confirm". '' for none. */
  readonly under: string;
  readonly spoken: string;
}

export interface PileShown extends ReturnPile {
  /** "Return 5" */
  readonly returnWords: string;
  readonly spoken: string;
}

export interface GroupsShown extends GroupsAsking {
  /** "See 3 Groups" */
  readonly words: string;
  readonly spoken: string;
}

export interface UpcomingShown {
  readonly assessmentId: AssessmentId;
  readonly title: string;
  /** "4 of 26 in" */
  readonly isIn: string;
  /** Of its bar, in percent. */
  readonly fill: number;
  /** "Due Fri, Dec 4" */
  readonly due: string;
  readonly spoken: string;
}

export interface ToGradeView {
  readonly groups: readonly GroupsShown[];
  readonly stacks: readonly StackShown[];
  readonly piles: readonly PileShown[];
  readonly upcoming: readonly UpcomingShown[];
  readonly questions: readonly StudentQuestion[];
  /** The one button in the head. */
  readonly button: 'none' | 'start' | 'returnAll';
  /** "Return All 9" */
  readonly returnAll: string;
  /** Said while the work is on its way, or didn't come: there may be some. '' once it is all here. */
  readonly unsure: string;
  /** Nothing to grade, return or answer, and that is known: the tile is one line. */
  readonly isQuiet: boolean;
}

const MOST_BEHIND = 4;
const MOST_UPCOMING = 8;

function underWords({ quiz, minutes }: WorkStack): string {
  if (quiz) return quiz.toAssess ? `${quiz.toAssess} to Assess` : 'Ready to Confirm';
  return minutes ? `About ${minutes} Min` : '';
}

/** `seen`: when the teacher last looked, in milliseconds. 0 on a first look, when nothing is new. */
export function stackShown(stack: WorkStack, seen: number, nameOf: (id: StudentId) => string): StackShown {
  const { assessmentId, title, toGrade, isLate, quiz, top } = stack;
  const isNew = seen > 0 && stack.newest > seen;
  const waits = quiz && (quiz.toAssess ? `${quiz.toAssess} to assess` : 'ready to confirm');
  const marks = [`${toGrade} to grade`, waits, isNew && 'new work', isLate && 'late'].filter(Boolean).join(', ');
  return {
    assessmentId,
    title,
    count: toGrade,
    behind: Math.min(MOST_BEHIND, toGrade - 1),
    isLate,
    isNew,
    isQuiz: quiz !== null,
    sheet: top,
    name: nameOf(top.studentId),
    under: underWords(stack),
    spoken: `${title}, ${marks}. ${quiz ? 'Open the results.' : 'Open this stack.'}`,
  };
}

const pileShown = (pile: ReturnPile): PileShown => ({
  ...pile,
  returnWords: `Return ${pile.toReturn}`,
  spoken: `${pile.title}, ${pile.toReturn} graded, to return. Review them.`,
});

function groupsShown(asking: GroupsAsking): GroupsShown {
  const groups = asking.count === 1 ? 'Group' : 'Groups';
  return {
    ...asking,
    words: `See ${asking.count} ${groups}`,
    spoken: `${asking.title}, ${asking.count} ${groups} Asking to work together. See them.`,
  };
}

/** What is due next, but for what already has a stack or a pile. */
function upcomingShown(classId: ClassId, shown: ReadonlySet<AssessmentId>): readonly UpcomingShown[] {
  return readDueWork(classId)
    .filter(({ id, takesWork }) => takesWork && !shown.has(id))
    .slice(0, MOST_UPCOMING)
    .map(({ id, title, due, isIn, of }) => ({
      assessmentId: id,
      title,
      isIn: `${isIn} of ${of} in`,
      fill: of ? (isIn / of) * 100 : 0,
      due: `Due ${dueDay(due)}`,
      spoken: `${title}, ${isIn} of ${of} in, due ${dueDay(due)}`,
    }));
}

const UNSURE: Readonly<Record<WorkLoad, string>> = {
  off: '',
  ready: '',
  reading: LABELS.loading,
  more: LABELS.loading,
  failed: LABELS.notLoaded,
  partial: LABELS.someNotLoaded,
};

/** `seen`: as `stackShown` has it, in text. */
export const readToGradeView = kept((classId: ClassId, seen: string): ToGradeView => {
  const { stacks, piles } = readInbox(classId);
  const names = new Map(readStudents(classId, 'lastName').map(({ id, name }) => [id, name]));
  const groups = readGroupsAsking(classId).map(groupsShown);
  const questions = readEveryQuestion(classId);
  const unsure = UNSURE[readWorkLoad(classId)];
  const toReturn = piles.reduce((sum, pile) => sum + pile.toReturn, 0);
  return {
    groups,
    stacks: stacks.map(stack => stackShown(stack, Number(seen), id => names.get(id) ?? '')),
    piles: piles.map(pileShown),
    upcoming: upcomingShown(classId, new Set([...stacks, ...piles].map(({ assessmentId }) => assessmentId))),
    questions,
    button: stacks.length ? 'start' : piles.length > 1 ? 'returnAll' : 'none',
    returnAll: `Return All ${toReturn}`,
    unsure,
    isQuiet: !unsure && !stacks.length && !piles.length && !groups.length && !questions.length,
  };
});

export type InboxView = 'stacks' | 'rollcall';

/** Which of the two the class was last on. */
export const readInboxView = (classId: ClassId): InboxView =>
  readClassChoice('inbox-view', classId) === 'rollcall' ? 'rollcall' : 'stacks';

/** One page of an open stack. */
export interface PageShown {
  readonly studentId: StudentId;
  /** "Ana Ruiz and Ben Lee", "Ana Ruiz and 2 more". */
  readonly name: string;
  readonly sheet: WorkSheet;
  /** "3 pages", '' for one. */
  readonly pages: string;
  readonly sent: string;
  readonly isLate: boolean;
  readonly spoken: string;
}

interface NotInShown {
  readonly id: StudentId;
  readonly name: string;
  readonly shortName: string;
}

export interface OpenStackShown {
  readonly pages: readonly PageShown[];
  readonly notIn: readonly NotInShown[];
}

const togetherWords = ([first = '', second = '', ...more]: readonly string[]): string => {
  if (!second) return first;
  return more.length ? `${first} and ${more.length + 1} more` : `${first} and ${second}`;
};

export const readOpenStackShown = kept((classId: ClassId, assessmentId: AssessmentId): OpenStackShown => {
  const { pieces, notIn } = readOpenStack(classId, assessmentId);
  const students = new Map(readStudents(classId, 'lastName').map(student => [student.id, student]));
  return {
    pages: pieces.map(({ studentId, members, sheet, pages, sent, isLate }) => {
      const name = togetherWords(members.map(id => students.get(id)?.name ?? ''));
      const pageWords = pages > 1 ? `${pages} pages` : '';
      const said = [name, pageWords, isLate && 'late'].filter(Boolean).join(', ');
      return { studentId, name, sheet, pages: pageWords, sent, isLate, spoken: `${said}. Open in the grader.` };
    }),
    notIn: notIn.flatMap(id => {
      const student = students.get(id);
      return student ? [{ id, name: student.name, shortName: shortNameOf(student) }] : [];
    }),
  };
});

/** Who to grade, and on what: `studentId` first, then on through `studentIds`. */
export interface GradeAsk {
  readonly assessmentId: AssessmentId;
  readonly studentId: StudentId;
  readonly studentIds: readonly StudentId[];
  /** Every stack to grade after it, this one first: the last goes round to those above. Null for a student in none. */
  readonly run: readonly GradingStart[] | null;
  /** The run is over the piles to return, and stops only at the grades still waiting. Left out, it is over the work to
      grade. */
  readonly isReview?: boolean;
}

/** From this one on, and round to those above it. */
function roundFrom(all: readonly GradingStart[], assessmentId: AssessmentId): readonly GradingStart[] {
  const at = Math.max(
    0,
    all.findIndex(each => each.assessmentId === assessmentId),
  );
  return [...all.slice(at), ...all.slice(0, at)].map(each => ({
    assessmentId: each.assessmentId,
    studentIds: each.studentIds,
  }));
}

/** A quiz's stack opens its results, and is in no run. */
const runFrom = (classId: ClassId, assessmentId: AssessmentId): readonly GradingStart[] =>
  roundFrom(
    readInbox(classId).stacks.filter(({ quiz }) => !quiz),
    assessmentId,
  );

/** Where a press on a stack or a page starts grading: on this student, then the rest of the stack in the order it was
 * sent. */
export function startAt(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): GradeAsk {
  const stack = readInbox(classId).stacks.find(each => each.assessmentId === assessmentId);
  if (!stack) return { assessmentId, studentId, studentIds: [studentId], run: null };
  return { assessmentId, studentId, studentIds: stack.studentIds, run: runFrom(classId, assessmentId) };
}

/** Where a press on a pile starts looking over what goes back: its first student, the rest of the pile, then the next
 * pile. Null for a quiz, which is looked over on its own page, and for a pile that has gone. */
export function reviewAt(classId: ClassId, assessmentId: AssessmentId, door = { readInbox }): GradeAsk | null {
  const piles = door.readInbox(classId).piles.filter(({ isQuiz }) => !isQuiz);
  const pile = piles.find(each => each.assessmentId === assessmentId);
  const [studentId] = pile?.studentIds ?? [];
  if (!pile || !studentId) return null;
  return {
    assessmentId,
    studentId,
    studentIds: pile.studentIds,
    run: roundFrom(piles, assessmentId),
    isReview: true,
  };
}

/** A place to drop files, or to press to add some. */
export interface WorkTarget {
  readonly assessmentId: AssessmentId;
  /** Its title, with the day it was assigned when another has the same one. */
  readonly title: string;
  /** "16 Not In", '' for none. */
  readonly notIn: string;
  readonly spoken: string;
}

const MOST_TARGETS = 7;

export const readTargets = kept((classId: ClassId): readonly WorkTarget[] => {
  const { taking } = readInbox(classId);
  return taking.slice(0, MOST_TARGETS).map(({ assessmentId, title, assigned, notIn }) => {
    const isShared = taking.filter(each => each.title.trim().toLowerCase() === title.trim().toLowerCase()).length > 1;
    const name = isShared && assigned ? `${title} (${shortDate(assigned)})` : title;
    const words = notIn ? `${notIn} Not In` : '';
    return {
      assessmentId,
      title: name,
      notIn: words,
      spoken: [`Add Work For ${name}`, words].filter(Boolean).join(', '),
    };
  });
});

const shortDate = (day: string): string => dueDay(day).split(', ')[1] ?? '';

/** Up to two still taking work with someone not in, for the line that says All Caught Up. */
export const readChips = kept((classId: ClassId): readonly WorkTarget[] =>
  readTargets(classId)
    .filter(({ notIn }) => notIn)
    .slice(0, 2)
    .map(chip => ({ ...chip, spoken: `${chip.title}, ${chip.notIn}. See Who.` })),
);

/** The next one due of those taking work, else the one assigned last. */
function nextDue(taking: readonly Taking[], today: string): Taking | null {
  const due = taking.filter(each => each.due && each.due >= today).sort((a, b) => a.due.localeCompare(b.due));
  return due[0] ?? taking[0] ?? null;
}

/** Which assessment work is added to, where nothing waits. */
export interface WorkChoices {
  /** The three assigned last. */
  readonly places: readonly WorkTarget[];
  /** The one chosen until the teacher picks. Null when none takes work. */
  readonly first: AssessmentId | null;
}

const MOST_CHOICES = 3;

export const readWorkChoices = kept((classId: ClassId): WorkChoices => ({
  places: readTargets(classId).slice(0, MOST_CHOICES),
  first: nextDue(readInbox(classId).taking.slice(0, MOST_CHOICES), readToday(classId))?.assessmentId ?? null,
}));

/** What takes work next, where nothing waits. */
export interface NextTaking {
  readonly assessmentId: AssessmentId;
  /** "Light Lab, open until Fri · 16 not in yet" */
  readonly words: string;
}

export const readNextTaking = kept((classId: ClassId): NextTaking | null => {
  const next = nextDue(readInbox(classId).taking, readToday(classId));
  if (!next) return null;
  const until = next.closes && `, open until ${dueDay(next.closes).slice(0, 3)}`;
  const notIn = next.notIn ? ` · ${next.notIn} not in yet` : '';
  return { assessmentId: next.assessmentId, words: next.title + until + notIn };
});

/** Whether an assessment can still take files: it can stop while its place to drop them is on screen. */
export const isTaking = (classId: ClassId, assessmentId: AssessmentId): boolean =>
  readInbox(classId).taking.some(each => each.assessmentId === assessmentId);

/** Whose work is first when Start Grading, or To Grade, is pressed. With only quizzes waiting, the first quiz. */
export function firstWaiting(classId: ClassId): GradeAsk | { readonly quiz: AssessmentId } | null {
  const { stacks } = readInbox(classId);
  const first = stacks.find(({ quiz }) => !quiz);
  const [studentId] = first?.studentIds ?? [];
  if (first && studentId) return startAt(classId, first.assessmentId, studentId);
  return stacks[0] ? { quiz: stacks[0].assessmentId } : null;
}

/** The same as one shape, which crosses to the Mac: a student's work, or a quiz to open, or neither. */
interface FirstWaiting {
  readonly ask: GradeAsk | null;
  readonly quiz: AssessmentId | null;
}

export function readFirstWaiting(classId: ClassId): FirstWaiting {
  const first = firstWaiting(classId);
  if (!first) return { ask: null, quiz: null };
  return 'quiz' in first ? { ask: null, quiz: first.quiz } : { ask: first, quiz: null };
}

/** How many of the cards show. A pile to return is taller by its button, and there is room for one row of those: a second
 * is left out whole, never cut. */
export function cardsShown(
  { groups, stacks, piles }: Pick<ToGradeView, 'groups' | 'stacks' | 'piles'>,
  { places, columns }: Pick<StacksFit, 'places' | 'columns'>,
): number {
  const before = groups.length + stacks.length;
  return piles.length ? Math.min(places, (Math.floor(before / columns) + 1) * columns) : places;
}
