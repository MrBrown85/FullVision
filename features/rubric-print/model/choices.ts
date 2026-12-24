// What the teacher chose to print, and what each choice offers.
import type { AssessmentId, RubricId, StudentId } from '../../../data-api/ids.ts';
import type { KeptPrinting, Printable, PrintedWork } from '../../../data-api/printable.ts';
import type { PrintedStudent, PrintStands } from '../../../data-api/rubricPrints.ts';
import type { NameOnSheet } from '../../../data-api/rubricSheets.ts';
import { LABELS } from './labels.ts';

export type SheetSize = 'full' | 'half' | 'quarter';
export type Who = 'unprinted' | 'changed' | 'scored' | 'all' | 'pick';
export const PARTS = [
  'description',
  'overall',
  'feedback',
  'criterionComments',
  'codes',
  'checks',
  'nextSteps',
] as const;
export type Part = (typeof PARTS)[number];

export interface RubricChoices {
  /** The work it is printed for. Null for a rubric nothing uses. */
  readonly assessmentId: AssessmentId | null;
  readonly isBlank: boolean;
  readonly copies: number;
  readonly who: Who;
  readonly picked: readonly StudentId[];
  readonly size: SheetSize;
  /** The size last chosen, which a whole group goes back to. */
  readonly ownSize: SheetSize;
  readonly name: NameOnSheet;
  readonly include: Readonly<Record<Part, boolean>>;
}

/** What the box was opened on. */
export interface PrintAsked {
  readonly assessmentId: AssessmentId | null;
  readonly rubricId: RubricId | null;
  /** Opened on one student. */
  readonly studentId: StudentId | null;
  readonly isBlank: boolean;
  /** Another class's rubric: only a blank one. */
  readonly onlyBlank: boolean;
}

/** Letter paper with quarter-inch margins. `text` is in points, and shrinks no further than `least`. */
export const SIZES: Readonly<
  Record<SheetSize, { readonly perPage: number; readonly text: number; readonly least: number }>
> = {
  full: { perPage: 1, text: 12.5, least: 9 },
  half: { perPage: 2, text: 10, least: 6.5 },
  quarter: { perPage: 4, text: 8, least: 5.5 },
};
export const SIZE_NAMES = [
  { id: 'full', name: '1' },
  { id: 'half', name: '2' },
  { id: 'quarter', name: '4' },
] as const;
export const NAMES = [
  { id: 'preferred', name: 'Preferred Name' },
  { id: 'first', name: 'First Name' },
] as const;
export const MOST_COPIES = 40;

const STARTS_OFF: readonly string[] = ['description', 'nextSteps'];

const sizeFor = (count: number): SheetSize => (count > 2 ? 'quarter' : count === 2 ? 'half' : 'full');

export const copiesOf = (typed: number): number => Math.min(MOST_COPIES, Math.max(1, Math.round(typed) || 1));

/** Where the box starts: the student it was opened on, else those not printed yet once any are, else everyone. */
export function firstChoices(
  asked: PrintAsked,
  kept: KeptPrinting,
  uses: readonly PrintedWork[],
  students: (assessmentId: AssessmentId) => readonly PrintedStudent[],
): RubricChoices {
  const assessmentId = asked.onlyBlank ? null : (asked.assessmentId ?? uses[0]?.id ?? null);
  const isBlank = asked.isBlank || assessmentId === null;
  const roster = assessmentId ? students(assessmentId) : [];
  const one = isBlank ? undefined : roster.find(({ id }) => id === asked.studentId)?.id;
  const ownSize = SIZE_NAMES.find(({ id }) => id === kept.size)?.id ?? 'full';
  const isOn = (part: Part) => kept.include[part] ?? !STARTS_OFF.includes(part);
  return {
    assessmentId,
    isBlank,
    copies: copiesOf(roster.length),
    who: one ? 'pick' : anyPrinted(roster) ? 'unprinted' : 'all',
    picked: one ? [one] : [],
    size: one ? 'full' : ownSize,
    ownSize,
    name: kept.name,
    include: {
      description: isOn('description'),
      overall: isOn('overall'),
      feedback: isOn('feedback'),
      criterionComments: isOn('criterionComments'),
      codes: isOn('codes'),
      checks: isOn('checks'),
      nextSteps: isOn('nextSteps'),
    },
  };
}

export const anyPrinted = (students: readonly PrintedStudent[]): boolean => students.some(({ day }) => day !== '');

/** Who the sheets are for. */
export function chosenStudents(
  { who, picked }: Pick<RubricChoices, 'who' | 'picked'>,
  students: readonly PrintedStudent[],
): readonly PrintedStudent[] {
  if (who === 'all') return students;
  if (who === 'pick') return students.filter(({ id }) => picked.includes(id));
  if (who === 'scored') return students.filter(({ isScored }) => isScored);
  return students.filter(({ stands }) => stands === who);
}

/** Whose drafts are asked about: those the print would hold once their grades were returned. */
export function mayBePrinted(choices: RubricChoices, students: readonly PrintedStudent[]): readonly StudentId[] {
  const { who } = choices;
  const kinds: readonly PrintStands[] = who === 'unprinted' ? ['unprinted', 'unscored'] : ['changed', 'printed'];
  const found =
    who === 'unprinted' || who === 'changed'
      ? students.filter(({ stands }) => kinds.includes(stands))
      : who === 'scored'
        ? students
        : chosenStudents(choices, students);
  return found.map(({ id }) => id);
}

export interface WhoChoice {
  readonly id: Who | 'one';
  readonly name: string;
}

/** Which Students, each with its count. `one` is the student the box was opened on. */
export function whoChoices(
  students: readonly PrintedStudent[],
  picked: readonly StudentId[],
  one: StudentId | null,
): readonly WhoChoice[] {
  const count = (who: Who) => chosenStudents({ who, picked }, students).length;
  const name = students.find(({ id }) => id === one)?.name;
  return [
    ...(name ? [{ id: 'one', name: `This Student · ${name}` } as const] : []),
    ...(anyPrinted(students)
      ? [
          { id: 'unprinted', name: `Not Yet Printed · ${count('unprinted')}` } as const,
          { id: 'changed', name: `Changed Since Printed · ${count('changed')}` } as const,
        ]
      : []),
    { id: 'scored', name: `All Scored Students · ${count('scored')}` },
    { id: 'all', name: `All Students · ${students.length}` },
    { id: 'pick', name: picked.length ? `${LABELS.pickStudents} · ${picked.length}` : LABELS.pickStudents },
  ];
}

export function whoChosen({ who, picked }: RubricChoices, one: StudentId | null): WhoChoice['id'] {
  return who === 'pick' && picked.length === 1 && picked[0] === one ? 'one' : who;
}

/** Pick Students starts with nobody ticked. A whole group goes back to the size last chosen. */
export function chooseWho(choices: RubricChoices, who: WhoChoice['id'], one: StudentId | null): RubricChoices {
  if (who === 'one') return { ...choices, who: 'pick', picked: one ? [one] : [], size: 'full' };
  if (who === 'pick') return { ...choices, who, picked: [] };
  return { ...choices, who, picked: [], size: choices.ownSize };
}

/** Each tick sets the size: one student a full page, two half, more quarters. */
export function pickStudent(choices: RubricChoices, id: StudentId, isOn: boolean): RubricChoices {
  const others = choices.picked.filter(each => each !== id);
  const picked = isOn ? [...others, id] : others;
  return { ...choices, picked, size: picked.length ? sizeFor(picked.length) : choices.size };
}

/** Another piece of work on the same rubric. */
export function chooseWork(
  choices: RubricChoices,
  assessmentId: AssessmentId,
  students: readonly PrintedStudent[],
): RubricChoices {
  const { who } = choices;
  const isGone = who === 'pick' || ((who === 'unprinted' || who === 'changed') && !anyPrinted(students));
  return { ...choices, assessmentId, picked: [], who: isGone ? 'all' : who };
}

export interface PartChoice {
  readonly id: Part;
  readonly name: string;
}

/** What a sheet can carry. A blank one has nothing of a student's. */
export function partsOf({ kind, rubric, hasDescription }: Printable, isBlank: boolean): readonly PartChoice[] {
  const own = (part: Part, name: string, isThere: boolean): readonly PartChoice[] =>
    isThere ? [{ id: part, name }] : [];
  const comments = {
    criteria: rubric?.isSinglePoint ? 'Work On and Went Beyond' : 'Criterion Comments',
    competencies: 'Competency Comments',
    overall: '',
  }[rubric?.rows ?? 'overall'];
  const overall = kind === 'rubric' ? 'Overall Level' : kind === 'complete' ? LABELS.mark : LABELS.score;
  return [
    ...own('description', 'Assignment Description', hasDescription),
    ...own('overall', overall, !isBlank),
    ...own('feedback', 'Feedback Comment', !isBlank),
    ...own('criterionComments', comments, !isBlank && comments !== ''),
    ...own('codes', 'Competency Codes', rubric?.hasCodes === true),
    ...own('checks', 'Checkboxes', rubric?.isAdvanced === true),
    ...own('nextSteps', 'Next Steps Reflection', rubric !== null),
  ];
}
