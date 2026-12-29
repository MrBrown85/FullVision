// The iPhone's Grade tab: what waits to be graded, what waits to be returned, and every assessment by day. Each piece says
// what its card on the Assignments page says, in the same words.
import type { Assignment } from '../../../data-api/classAssignments.ts';
import { readAssignments, readStudentsHavePage, shortDay } from '../../../data-api/classAssignments.ts';
import { readAssessments, readCategories } from '../../../data-api/assessments.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import { readCellShown } from '../../../data-api/grades.ts';
import { gradedWith, readGradeUnits } from '../../../data-api/groups.ts';
import { readGroupsAsking } from '../../../data-api/groupsAsking.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { readListening } from '../../../data-api/recordings.ts';
import { readReturnLists, readToReturn, returnWords } from '../../../data-api/returns.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { readQuizToGrade, readWaiting, takesWork } from '../../../data-api/waiting.ts';
import type { WorkCard, WorkChip } from './card.ts';
import { plural, toCard } from './card.ts';
import { filtersOn, isInDays, keepPhoneFilter, passesFilter, readPhoneFilter } from './phoneFilter.ts';

type PhoneListAt = 'toGrade' | 'toReturn' | 'recent' | 'all';

interface PhoneSegment {
  readonly at: PhoneListAt;
  readonly name: string;
}

interface PhoneChip {
  readonly look: string;
  readonly name: string;
  /** Its category's own colours, as numbers. Null for its look's. */
  readonly fill: number | null;
  readonly text: number | null;
}

interface PhonePiece {
  readonly id: AssessmentId;
  readonly title: string;
  /** Its answers wait on a computer. */
  readonly isQuiz: boolean;
  readonly toGrade: number;
  /** "3 to Grade", and "2 Groups Asking". '' for none. */
  readonly waiting: string;
  readonly asking: string;
  readonly chips: readonly PhoneChip[];
  /** "Due Dec 24". '' for none, as with the next four. */
  readonly due: string;
  readonly missing: string;
  readonly toReturn: string;
  readonly notIn: string;
  /** "All Graded", or how many are where no other count says what is left. */
  readonly graded: string;
}

interface PhoneDay {
  /** "Monday, Dec 14". */
  readonly name: string;
  readonly pieces: readonly PhonePiece[];
}

/** A piece with grades to return, and what Return asks. */
interface PhonePieceToReturn {
  readonly id: AssessmentId;
  readonly title: string;
  /** Whose grades are returned. */
  readonly students: readonly StudentId[];
  /** Whose card opens: the first with a grade waiting. */
  readonly first: StudentId;
  /** "Dec 14 · Avery, Mia". */
  readonly line: string;
  readonly question: string;
  readonly message: string;
  readonly button: string;
}

/** Work not assigned yet, to finish. */
interface PhoneUnassigned {
  readonly id: AssessmentId;
  readonly title: string;
  readonly due: string;
}

interface PhoneList {
  readonly at: PhoneListAt;
  /** Those with something in them. */
  readonly segments: readonly PhoneSegment[];
  readonly days: readonly PhoneDay[];
  readonly returns: readonly PhonePieceToReturn[];
  /** Only on All. */
  readonly unassigned: readonly PhoneUnassigned[];
  /** How many parts of the filter are on. */
  readonly filters: number;
  readonly isEmpty: boolean;
}

const NAMES: Readonly<Record<PhoneListAt, string>> = {
  toGrade: 'To Grade',
  toReturn: 'To Return',
  recent: 'Recent',
  all: 'All',
};
const GRADED = ['level', 'points', 'complete', 'incomplete', 'dibels'];

const dayFormat = (more: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', ...more });
const weekday = dayFormat({ weekday: 'long' });
const monthDay = dayFormat({ month: 'short', day: 'numeric' });
const dateOf = (day: string): string => (day ? monthDay.format(new Date(`${day}T12:00:00Z`)) : 'No Date');
const headingOf = (day: string): string =>
  day ? `${weekday.format(new Date(`${day}T12:00:00Z`))}, ${dateOf(day)}` : dateOf('');

const everyone = (classId: ClassId): readonly Student[] => readStudents(classId, 'lastName');
const newestFirst = (all: readonly Assignment[]): readonly Assignment[] =>
  [...all].sort((a, b) => b.assigned.localeCompare(a.assigned));

/** A css "hsl(280, 70%, 95%)" as the number Swift draws with. Null for a colour that isn't its own. */
function numberOf(css: string): number | null {
  const [h, s, l] = css.startsWith('hsl') ? (css.match(/[\d.]+/g) ?? []).map(Number) : [];
  if (h === undefined || s === undefined || l === undefined) return null;
  const part = (n: number): number => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - (s / 100) * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255);
  };
  return part(0) * 65536 + part(8) * 256 + part(4);
}

/** Those a phone has room for: not the Core Competencies, which are codes, nor No Category in a class with none. */
function chipsOf(classId: ClassId, id: AssessmentId, chips: readonly WorkChip[]): readonly PhoneChip[] {
  const hasCategories = readCategories(classId).length > 0;
  const linked = readAssessments(classId).find(each => each.id === id)?.competencyIds.length ?? 0;
  return chips
    .filter(({ look }) => look !== 'core' && (look !== 'category' || hasCategories))
    .map(({ look, name, fill, words }) => ({
      look,
      name: name === 'Competencies' && linked ? `${linked} ${linked === 1 ? 'Competency' : 'Competencies'}` : name,
      fill: numberOf(fill),
      text: numberOf(words),
    }));
}

function cardsOf(classId: ClassId): ReadonlyMap<AssessmentId, WorkCard> {
  const listening = readListening(classId);
  const makes = { today: readToday(classId), studentsHavePage: readStudentsHavePage(classId), copies: [] };
  const plain = { ...makes, isOpen: false, lists: null, isOneStudent: false, students: null, asking: 0 };
  return new Map(
    readAssignments(classId).map(work => [work.id, toCard(work, { ...plain, minutes: listening[work.id] ?? null })]),
  );
}

const countGraded = (classId: ClassId, id: AssessmentId): number =>
  everyone(classId).filter(student => GRADED.includes(readCellShown(classId, student.id, id).kind)).length;

/** Said only where no other count on the row says what is left. */
function gradedWords(graded: number, all: number, countsWork: boolean): string {
  if (!graded) return '';
  if (graded >= all) return 'All Graded';
  return countsWork ? '' : `${graded} of ${all} Graded`;
}

const dueOf = (classId: ClassId, { due }: Assignment): string =>
  due ? `Due ${shortDay(due, readToday(classId))}` : '';

interface Row {
  readonly work: Assignment;
  readonly piece: PhonePiece;
}

function rowOf(classId: ClassId, work: Assignment, card: WorkCard | undefined): Row {
  const { id, title, counts } = work;
  const [quiz, all] = [readQuizToGrade(classId, id), everyone(classId).length];
  const lists = readReturnLists(classId, id);
  const countsWork = lists?.takesWork === true;
  const notIn = countsWork ? lists.notIn.length : 0;
  const [toGrade, asking] = [quiz || counts.toGrade, readGroupsAsking(classId)[id] ?? 0];
  const left = toGrade + notIn + asking;
  const graded = left ? 0 : countGraded(classId, id);
  const said = (look: WorkChip['look']): string => card?.counts.find(each => each.look === look)?.name ?? '';
  return {
    work,
    piece: {
      id,
      title,
      isQuiz: quiz > 0,
      toGrade,
      waiting: toGrade ? `${toGrade} to Grade` : '',
      asking: asking ? `${plural(asking, 'Group', 'Groups')} Asking` : '',
      chips: chipsOf(classId, id, card?.chips ?? []),
      due: dueOf(classId, work),
      missing: said('missing'),
      toReturn: said('toReturn'),
      notIn: notIn ? `${notIn} Not In` : '',
      graded: gradedWords(graded, all, countsWork),
    },
  };
}

function returnsOf(classId: ClassId, { id, title, assigned, counts }: Assignment): PhonePieceToReturn | readonly [] {
  if (!counts.toReturn) return [];
  const students = everyone(classId);
  const waiting = readToReturn(
    classId,
    id,
    students.map(student => student.id),
  );
  const isWaiting = (studentId: StudentId): boolean => waiting?.students.includes(studentId) ?? false;
  const unit = readGradeUnits(classId, id)?.find(({ members }) => members.some(isWaiting));
  const first = unit?.studentId ?? students.find(student => isWaiting(student.id))?.id;
  if (!waiting || !first) return [];
  // In the order the message names them.
  const names = students.filter(student => waiting.students.includes(student.id)).map(({ shortName }) => shortName);
  const { label, question } = returnWords(waiting.students.length);
  return {
    id,
    title,
    students: waiting.students,
    first,
    line: `${dateOf(assigned)} · ${names.sort((a, b) => a.localeCompare(b)).join(', ')}`,
    question,
    message: [waiting.who, waiting.leftOut].filter(Boolean).join(' '),
    button: label,
  };
}

function daysOf(rows: readonly Row[]): readonly PhoneDay[] {
  const names = [...new Set(rows.map(({ work }) => headingOf(work.assigned)))];
  return names.map(name => ({
    name,
    pieces: rows.filter(({ work }) => headingOf(work.assigned) === name).map(({ piece }) => piece),
  }));
}

/** Whether the class has anything to say in To Grade. Only one that hasn't has Recent. */
const listsWork = (classId: ClassId, rows: readonly Row[]): boolean =>
  readWaiting(classId, [], []).toGrade !== null || rows.some(({ piece }) => piece.isQuiz);

/** `asked`: the list on screen, or null as it opens: All while a filter is on, else To Grade, or what there is when nothing
 * waits. Recent is a range of its own, so it lets go of the filter's. */
export function readPhoneList(classId: ClassId, asked: PhoneListAt | null): PhoneList {
  const cards = cardsOf(classId);
  const all = newestFirst(readAssignments(classId));
  const assigned = all.filter(({ isDraft }) => !isDraft);
  const rows = assigned.map(work => rowOf(classId, work, cards.get(work.id)));
  const waiting = rows.filter(({ piece }) => piece.toGrade > 0);
  const returns = assigned.flatMap(work => returnsOf(classId, work));
  const isThere: Readonly<Record<PhoneListAt, boolean>> = {
    toGrade: waiting.length > 0,
    toReturn: returns.length > 0,
    recent: !listsWork(classId, rows),
    all: true,
  };
  const segments = (['toGrade', 'toReturn', 'recent', 'all'] as const).filter(at => isThere[at]);
  const kept = readPhoneFilter(classId);
  const first = segments.find(at => at !== 'toReturn') ?? 'all';
  const at = asked && isThere[asked] ? asked : !asked && filtersOn(kept) ? 'all' : first;
  const filter = at === 'recent' ? { ...kept, date: [] } : kept;
  if (at === 'recent' && kept.date.length) keepPhoneFilter(classId, filter);
  const isGraded = ({ id }: Assignment): boolean => countGraded(classId, id) >= everyone(classId).length;
  const isShown = ({ work }: Row): boolean =>
    passesFilter(classId, filter, work, isGraded) && (at !== 'recent' || isInDays(classId, 'month', work.assigned));
  const unassigned = all.filter(({ isDraft }) => isDraft);
  return {
    at,
    segments: segments.map(each => ({ at: each, name: NAMES[each] })),
    // To Grade always shows everything that waits.
    days: daysOf(at === 'toGrade' ? waiting : rows.filter(isShown)),
    returns,
    unassigned:
      at === 'all' ? unassigned.map(work => ({ id: work.id, title: work.title, due: dueOf(classId, work) })) : [],
    filters: filtersOn(filter),
    isEmpty: !all.length,
  };
}

interface PhonePieceMenu {
  /** "Labs · Dec 11". */
  readonly line: string;
  readonly toGrade: number;
  /** Whom grading starts with. */
  readonly firstToGrade: string;
  readonly notIn: number;
  readonly notInNames: string;
  readonly offersScan: boolean;
  readonly offersWall: boolean;
  readonly everyone: number;
}

/** "Logan F." */
const initialled = ({ shortName, name, lastName }: Student): string =>
  [shortName || name, lastName.trim() && `${lastName.trim().charAt(0)}.`].filter(Boolean).join(' ');

/** What a piece's ⋯ offers. Null once it is gone. */
export function readPieceMenu(classId: ClassId, id: AssessmentId): PhonePieceMenu | null {
  const work = readAssignments(classId).find(each => each.id === id && !each.isDraft);
  if (!work) return null;
  const students = everyone(classId);
  const lists = takesWork(classId, id) ? readReturnLists(classId, id) : null;
  const those = (ids: readonly StudentId[]) => students.filter(student => ids.includes(student.id));
  const [toGrade, notIn] = [those(lists?.toGrade ?? []), those(lists?.notIn ?? [])];
  const isAlone = ({ id: studentId }: Student): boolean =>
    gradedWith({ classId, studentId, assessmentId: id }).length < 2;
  const category = readCategories(classId).length ? (work.category?.name ?? '') : '';
  return {
    line: [category, dateOf(work.assigned)].filter(Boolean).join(' · '),
    toGrade: lists ? work.counts.toGrade : 0,
    firstToGrade: toGrade[0]?.name ?? '',
    notIn: notIn.length,
    notInNames: notIn.map(initialled).join(', '),
    // Offered where the computer offers Add Work for the Class.
    offersScan: work.scoring !== 'dibels' && students.some(isAlone),
    offersWall: lists !== null,
    everyone: students.length,
  };
}
