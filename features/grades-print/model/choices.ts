// What a teacher chooses in Print Grades, and which choices each sheet takes.
import type { AssessmentId } from '../../../data-api/ids.ts';
import type { KeptPrinting, PrintedClass, PrintedWork, ScoresAs } from '../../../data-api/printGrades.ts';

export interface PrintChoices extends KeptPrinting {
  /** blank: the Grades sheet with its score boxes empty. attendance: school days in place of the work. */
  readonly sheet: 'grades' | 'blank' | 'attendance';
  /** 'all', 'custom', or a term's number: the year to date, as of its end. */
  readonly term: string;
  /** Custom Dates, as YYYY-MM-DD. '' leaves that end open. */
  readonly from: string;
  readonly to: string;
  /** Custom Dates takes work with no date too. */
  readonly undated: boolean;
  readonly work: 'all' | 'shown' | 'pick';
  readonly picked: readonly AssessmentId[];
  readonly scoresAs: ScoresAs;
}

/** The work the Gradebook's filters leave. Null when none is on. */
export type ShownWork = readonly AssessmentId[] | null;

export const firstChoices = (kept: KeptPrinting, given: Pick<PrintedClass, 'gradingStyle'> | null): PrintChoices => ({
  ...kept,
  sheet: 'grades',
  term: 'all',
  from: '',
  to: '',
  undated: false,
  work: 'all',
  picked: [],
  scoresAs: given?.gradingStyle === 'letter' ? 'percent' : 'proficiency',
});

/** One of the things a menu offers. */
export interface PrintOption {
  readonly id: string;
  readonly name: string;
}

const choice = <Id extends string>(id: Id, name: string) => ({ id, name });
export const SHEETS = [
  choice('grades', 'Grades'),
  choice('blank', 'Blank Gradebook'),
  choice('attendance', 'Blank Attendance'),
];
export const SCORES = [
  choice('proficiency', 'Proficiency'),
  choice('percent', 'Percentages'),
  choice('points', 'Points'),
];
export const STUDENTS = [
  choice('both', 'Pupil # and Name'),
  choice('name', 'Name Only'),
  choice('number', 'Pupil # Only'),
];
export const SORTS = [choice('last', 'Last Name'), choice('first', 'First Name'), choice('number', 'Pupil #')];
export const PAPERS = [choice('letter', 'Letter'), choice('legal', 'Legal')];
export const SIZES = [choice('normal', 'Normal'), choice('compact', 'Compact')];

export const termName = ({ name, number }: PrintedClass['terms'][number]): string =>
  `${name || `Term ${number}`} Year to Date`;

export const termChoices = (terms: PrintedClass['terms']) => [
  choice('all', 'All Time'),
  ...terms.map(term => choice(String(term.number), termName(term))),
  choice('custom', 'Custom Dates'),
];

export const workChoices = (shown: ShownWork) => [
  choice('all', 'All Assessments'),
  ...(shown ? [choice('shown', 'Shown in the Gradebook')] : []),
  choice('pick', 'Pick Assessments'),
];

/** The final grade is as of a term's end or today, so Custom Dates has none. */
export const takesFinal = ({ sheet, term }: PrintChoices): boolean => sheet === 'grades' && term !== 'custom';

/** Which choices the sheet takes. One it doesn't is dimmed, and keeps its place. */
export interface PrintTakes {
  /** Term and Assessments. */
  readonly work: boolean;
  /** Scores, Class Average Row and Late Marks. */
  readonly scores: boolean;
  readonly finalGrade: boolean;
}

export const takes = (choices: PrintChoices): PrintTakes => ({
  work: choices.sheet !== 'attendance',
  scores: choices.sheet === 'grades',
  finalGrade: takesFinal(choices),
});

/** From the earlier date to the later, whichever way round they were given. */
export function datesOf({ term, from, to }: PrintChoices, terms: PrintedClass['terms']): readonly [string, string] {
  if (term === 'custom') return from && to && from > to ? [to, from] : [from, to];
  return ['', terms.find(({ number }) => String(number) === term)?.ends ?? ''];
}

/** The work in the dates chosen. Undated work is part of every year to date; Custom Dates asks. */
function workInDates({ work, terms }: PrintedClass, choices: PrintChoices): readonly PrintedWork[] {
  const [from, to] = datesOf(choices, terms);
  return work.filter(({ assigned }) =>
    assigned ? assigned >= from && (!to || assigned <= to) : choices.term !== 'custom' || choices.undated,
  );
}

/** Earliest first, with undated work last. */
export const byDate = (a: PrintedWork, b: PrintedWork): number =>
  (a.assigned || '9999').localeCompare(b.assigned || '9999');

/** What Pick Assessments lists. */
export const workToPick = (given: PrintedClass, choices: PrintChoices): readonly PrintedWork[] =>
  [...workInDates(given, choices)].sort(byDate);

/** The work that prints. */
export function workChosen(given: PrintedClass, choices: PrintChoices, shown: ShownWork): readonly PrintedWork[] {
  const only = { all: null, shown, pick: choices.picked }[choices.work];
  return workInDates(given, choices).filter(({ id }) => !only || only.includes(id));
}
