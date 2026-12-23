// What the Dashboard says of a class, card by card: one rule answers for the whole page, on the web and on the Mac.
import { readClassProblem } from '../../../data-api/classes.ts';
import type { ClassGrade, MissingLate } from '../../../data-api/glance.ts';
import { readClassGrade, readMissingLate } from '../../../data-api/glance.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { GradingStart, WorkLoad, WorkSummary } from '../../../data-api/work.ts';
import { readWorkLoad, readWorkSummary } from '../../../data-api/work.ts';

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
}

interface ToGradeCard extends Card {
  /** The number is shown when `ready`, and when `partial` with a warning beside it: it may leave quiz answers out. */
  readonly load: WorkLoad;
  readonly start: GradingStart | null;
}

export interface MissingLateCard extends Card {
  /** Who and what the Gradebook is narrowed to. Empty for all of it. */
  readonly students: readonly StudentId[];
  readonly assessments: readonly AssessmentId[];
}

export interface Dashboard {
  /** Why the class could not be opened, '' when it could. */
  readonly problem: string;
  readonly hasStudents: boolean;
  readonly average: AverageCard;
  /** Null while the class takes no work. */
  readonly toGrade: ToGradeCard | null;
  readonly missingLate: MissingLateCard;
}

const say = (words: string): CardNote => ({ count: null, words, isOld: false });
const counted = (count: number, words: string): CardNote => ({ count, words, isOld: false });
const some = (count: number, one: string, many: string): readonly CardNote[] =>
  count ? [counted(count, count === 1 ? one : many)] : [];

function averageCard({ text, level, word }: ClassGrade): AverageCard {
  return { value: text || '—', level, word, notes: text ? [] : [say('No scores yet.')], spoken: '' };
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

function toGradeCard(work: WorkSummary, load: WorkLoad): ToGradeCard {
  const { toGrade, start } = work;
  const isWhole = load !== 'partial';
  const notes = workNotes(work, isWhole);
  const says = spoken(
    `${toGrade} to grade${isWhole ? '' : ' so far'}`,
    notes,
    start ? 'start grading' : 'open Assignments',
  );
  return { load, value: String(toGrade), notes, spoken: says, start };
}

/** The number is on the line above, so one kind alone says only that it is all of them. */
function missingNotes({ missing, late }: MissingLate): readonly CardNote[] {
  if (missing && late) return [counted(missing, 'Missing'), counted(late, 'Late')];
  if (missing) return [say('All Missing')];
  return [say(late ? 'All Late' : 'Nothing is missing or late.')];
}

function missingLateCard(found: MissingLate): MissingLateCard {
  const { students, assessments } = found;
  const total = found.missing + found.late;
  const notes = missingNotes(found);
  const does = 'open the Gradebook';
  const says = total ? spoken(`${total} missing or late`, notes, does) : `Nothing is missing or late: ${does}`;
  return { value: String(total), notes, spoken: says, students, assessments };
}

const DOOR = { readClassProblem, readStudents, readClassGrade, readWorkSummary, readWorkLoad, readMissingLate };

export function readDashboard(classId: ClassId, door = DOOR): Dashboard {
  const work = door.readWorkSummary(classId);
  return {
    problem: door.readClassProblem(classId),
    hasStudents: door.readStudents(classId, 'lastName').length > 0,
    average: averageCard(door.readClassGrade(classId)),
    toGrade: work && toGradeCard(work, door.readWorkLoad(classId)),
    missingLate: missingLateCard(door.readMissingLate(classId)),
  };
}
