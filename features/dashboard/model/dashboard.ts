// What the Dashboard says of a class, card by card: one rule answers for the whole page, on the web and on the Mac.
import { kept } from '../../../data-api/changes.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import { readClass, readClassProblem, readClassState } from '../../../data-api/classes.ts';
import { CLASS_NOT_READ } from '../../../data-api/notRead.ts';
import type { ClassGrade, GradeChange, MissingLate } from '../../../data-api/glance.ts';
import {
  readClassGrade,
  readGradeBands,
  readGradeChange,
  readMissingLate,
  readNextReport,
} from '../../../data-api/glance.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { readOldPhotos } from '../../../data-api/oldPhotos.ts';
import { readStudents } from '../../../data-api/students.ts';
import { takesSentWork } from '../../../data-api/recentWork.ts';
import type { GradingStart, WorkLoad, WorkSummary } from '../../../data-api/work.ts';
import { readWorkLoad, readWorkSummary } from '../../../data-api/work.ts';
import { LABELS } from './labels.ts';
import type { NextReportCard } from './nextReport.ts';
import { nextReportCard } from './nextReport.ts';

/** One part of the line under a number: "4 Not Returned", or words alone. */
export interface CardNote {
  readonly count: number | null;
  readonly words: string;
  /** Has waited a week or more. */
  readonly isOld: boolean;
}

interface Card {
  readonly value: string;
  readonly notes: readonly CardNote[];
  /** What a screen reader says of it, in place of all it shows. '' when it reads as it stands. */
  readonly spoken: string;
}

export interface AverageCard extends Card {
  readonly level: number;
  /** "Proficient", or '' in a Letter class. */
  readonly word: string;
  /** Since the last report. Null when there is nothing to say. */
  readonly change: GradeChange | null;
  /** The levels, or letters, anyone has. */
  readonly bands: readonly BandShown[];
}

/** The students at one level, or one letter. */
export interface BandShown {
  readonly level: number;
  readonly name: string;
  /** A to Z. */
  readonly students: readonly string[];
}

interface ToGradeCard extends Card {
  /** The number is shown when `ready`, and when `partial` or `more` with words beside it: it may leave quiz answers out. */
  readonly load: WorkLoad;
  readonly start: GradingStart | null;
  /** The class has an Inbox, which a press shows with nothing to grade. */
  readonly hasInbox: boolean;
}

export interface MissingLateCard extends Card {
  /** Who and what the Gradebook is narrowed to. Empty for all of it. */
  readonly students: readonly StudentId[];
  readonly assessments: readonly AssessmentId[];
}

export interface Dashboard {
  /** Said in place of the cards: why the class could not be opened, or that it is still being read. '' with cards to show. */
  readonly problem: string;
  /** More of why, in a sentence. '' when there is none. */
  readonly problemText: string;
  /** With a problem: whether asking for the class again could help. `trySavingAgain` does. */
  readonly canTryAgain: boolean;
  /** Known to have none, not only none so far. */
  readonly hasNoStudents: boolean;
  readonly hasStudents: boolean;
  readonly average: AverageCard;
  /** Null while the class takes no work. */
  readonly toGrade: ToGradeCard | null;
  readonly missingLate: MissingLateCard;
  readonly nextReport: NextReportCard;
}

const say = (words: string): CardNote => ({ count: null, words, isOld: false });
const counted = (count: number, words: string): CardNote => ({ count, words, isOld: false });
const some = (count: number, one: string, many: string): readonly CardNote[] =>
  count ? [counted(count, count === 1 ? one : many)] : [];

/** Why a page with nothing to show can't say there is none. '' when it can. */
const UNSURE: Readonly<Record<ClassState, string>> = {
  here: '',
  offline: '',
  coming: LABELS.checking,
  unchecked: LABELS.checking,
  failed: LABELS.classFailed,
};
/** A card with nothing to show, in a class not known to have none. */
const unsureCard = (unsure: string): Card => ({ value: '—', notes: [say(unsure)], spoken: '' });

function averageCard({ text, level, word }: ClassGrade, unsure: string, more: AverageMore): AverageCard {
  if (!text) return { ...unsureCard(unsure || 'No scores yet.'), level, word, change: null, bands: [] };
  return { value: text, level, word, notes: [], spoken: '', ...more };
}

type AverageMore = Pick<AverageCard, 'change' | 'bands'>;

function bandsShown(classId: ClassId, door: typeof DOOR): readonly BandShown[] {
  const names = new Map(door.readStudents(classId, 'lastName').map(({ id, name }) => [id, name]));
  return door
    .readGradeBands(classId)
    .filter(({ students }) => students.length)
    .map(({ level, name, students }) => ({
      level,
      name,
      students: students.map(id => names.get(id) ?? '').sort((a, b) => a.localeCompare(b)),
    }));
}

/** A week is long enough to say so. */
const OLD = 7;

function workNotes(work: WorkSummary, isWhole: boolean): readonly CardNote[] {
  const { toGrade, groups, revised, notReturned, questions, oldestDays } = work;
  if (isWhole && !toGrade && !notReturned && !questions)
    return [say('All Caught Up'), counted(work.returnedThisWeek, 'Returned This Week')];
  return [
    // Only when it is all group work: the number then says how many groups.
    ...(groups === toGrade ? some(groups, 'Group', 'Groups') : []),
    ...some(revised, 'Revised', 'Revised'),
    counted(notReturned, 'Not Returned'),
    ...(toGrade && oldestDays >= OLD ? [{ ...say(`Oldest ${oldestDays} Days`), isOld: true }] : []),
    ...some(questions, 'Question', 'Questions'),
  ];
}

/** "9 to grade, 4 not returned, oldest 11 days: start grading": all that the card shows, and what pressing it does. */
function spoken(counts: string, notes: readonly CardNote[], does: string): string {
  const rest = notes.map(({ count, words }) => (count === null ? words : `${count} ${words}`)).join(', ');
  return `${counts}, ${rest.toLowerCase()}: ${does}`;
}

function toGradeCard(work: WorkSummary, load: WorkLoad, unsure: string, hasInbox: boolean): ToGradeCard {
  const { toGrade, start } = work;
  if (unsure && !toGrade && !work.notReturned && !work.questions)
    return { ...unsureCard(unsure), load, start, hasInbox };
  const isWhole = load !== 'partial' && load !== 'more';
  const notes = workNotes(work, isWhole);
  const says = spoken(
    `${toGrade} to grade${isWhole ? '' : ' so far'}`,
    notes,
    start ? 'start grading' : hasInbox ? 'go to the Inbox' : 'open Assignments',
  );
  return { load, value: String(toGrade), notes, spoken: says, start, hasInbox };
}

/** The number is on the line above, so one kind alone says only that it is all of them. */
function missingNotes({ missing, late }: MissingLate): readonly CardNote[] {
  if (missing && late) return [counted(missing, 'Missing'), counted(late, 'Late')];
  if (missing) return [say('All Missing')];
  return [say(late ? 'All Late' : 'Nothing is missing or late.')];
}

function missingLateCard(found: MissingLate, unsure: string): MissingLateCard {
  const { students, assessments } = found;
  const total = found.missing + found.late;
  if (unsure && !total) return { ...unsureCard(unsure), students, assessments };
  const notes = missingNotes(found);
  const does = 'open the Gradebook';
  const says = total ? spoken(`${total} missing or late`, notes, does) : `Nothing is missing or late: ${does}`;
  return { value: String(total), notes, spoken: says, students, assessments };
}

const DOOR = {
  readClassProblem,
  readClassState,
  readStudents,
  readClassGrade,
  readGradeBands,
  readGradeChange,
  readNextReport,
  readWorkSummary,
  readWorkLoad,
  readMissingLate,
  takesSentWork,
};

export function readDashboard(classId: ClassId, door = DOOR): Dashboard {
  const work = door.readWorkSummary(classId);
  const state = door.readClassState(classId);
  const unsure = UNSURE[state];
  const told = CLASS_NOT_READ[door.readClassProblem(classId) ?? 'failed'];
  const problemText = door.readClassProblem(classId) ? told.hint || told.title : '';
  const unsureTitle = problemText || state === 'failed' ? LABELS.classFailedTitle : unsure;
  const count = door.readStudents(classId, 'lastName').length;
  const isEmpty = !count;
  return {
    problem: isEmpty || problemText ? unsureTitle : '',
    problemText,
    canTryAgain: state === 'failed',
    hasNoStudents: isEmpty && !unsure,
    hasStudents: !isEmpty,
    average: averageCard(door.readClassGrade(classId), unsure, {
      change: door.readGradeChange(classId),
      bands: bandsShown(classId, door),
    }),
    toGrade: work && toGradeCard(work, door.readWorkLoad(classId), unsure, door.takesSentWork(classId)),
    missingLate: missingLateCard(door.readMissingLate(classId), unsure),
    nextReport: nextReportCard(door.readNextReport(classId), count),
  };
}

/** A class whose photos will soon be deleted. */
interface PhotosLine {
  readonly classId: ClassId;
  readonly words: string;
  /** It opens in Class Settings. */
  readonly isArchived: boolean;
}

export interface PhotosWarning {
  readonly lines: readonly PhotosLine[];
  /** "And 2 more classes.", '' for none. */
  readonly more: string;
}

const MOST_CLASSES = 3;

/** The soonest first, without the class now open. */
export const readPhotosWarning = kept((classId: ClassId): PhotosWarning => {
  const all = readOldPhotos(classId);
  const more = all.length - MOST_CLASSES;
  return {
    lines: all.slice(0, MOST_CLASSES).map(({ classId: id, words }) => {
      return { classId: id, words, isArchived: readClass(id)?.archived ?? false };
    }),
    more: more > 0 ? `And ${more} more ${more === 1 ? 'class' : 'classes'}.` : '',
  };
});
