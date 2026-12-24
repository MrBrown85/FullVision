// What is said over each column of a class list that isn't known outright, and the choices for it.
import type { Column, Held, ReadList } from './listColumns.ts';
import { codesIn, columnValues, hasNames, isNeverKept } from './listColumns.ts';
import { dateIn, isNumbers } from './listDates.ts';
import type { ImportPlan } from './importPlan.ts';
import { counted, listed } from './importPlan.ts';
import { IMPORT_LABELS } from './importLabels.ts';

interface FieldChoice {
  readonly id: Held;
  readonly name: string;
  readonly about: string;
}
/** What a column can be. An email address can't be one: none is kept. */
const FIELD_GROUPS: readonly { readonly name: string; readonly choices: readonly FieldChoice[] }[] = [
  {
    name: 'Name',
    choices: [
      { id: 'fullName', name: 'Full Name', about: 'Last, First or First Last, in one column.' },
      { id: 'lastName', name: 'Last Name', about: 'When the file has names in two columns.' },
      { id: 'firstName', name: 'First Name', about: 'When the file has names in two columns.' },
      { id: 'preferred', name: 'Preferred Name', about: 'The name they go by. MyEd calls it Usual First Name.' },
    ],
  },
  {
    name: 'About the Student',
    choices: [
      { id: 'number', name: 'Student Number', about: 'MyEd’s Pupil #. Matches students when you import again.' },
      { id: 'born', name: 'Date of Birth', about: '2012-05-15, May 15 2012, or 5/15/2012.' },
      { id: 'pronouns', name: 'Pronouns', about: 'As written, like she/her.' },
      { id: 'gender', name: 'Gender', about: 'M, F or X. Suggests pronouns to check; not kept.' },
    ],
  },
  {
    name: 'Support',
    choices: [
      { id: 'designations', name: 'Designations', about: 'BC letter codes, like P or Q.' },
      { id: 'ell', name: 'ELL', about: 'Yes, or blank.' },
    ],
  },
];

const headingOf = ({ columns }: ReadList, at: number): string => columns[at]?.heading || `Column ${at + 1}`;
const fieldName = (held: Held | null): string =>
  FIELD_GROUPS.flatMap(({ choices }) => choices).find(({ id }) => id === held)?.name ?? IMPORT_LABELS.dontImport;

/** The menu for a column, in its groups. A choice another column has says so; the two then swap. */
export function fieldChoices(list: ReadList, column: number) {
  const usedBy = (held: Held) => list.columns.findIndex(({ holds }, at) => holds === held && at !== column);
  return FIELD_GROUPS.map(({ name, choices }) => ({
    name,
    choices: choices.map(choice => {
      const other = usedBy(choice.id);
      return { ...choice, note: other < 0 ? choice.about : `Used by ${headingOf(list, other)}. ${choice.about}` };
    }),
  }));
}

/** Nothing about the file has to be checked: every column was known by its heading, and is kept or never is. */
export const isKnown = (list: ReadList): boolean =>
  hasNames(list) &&
  list.columns.some(({ heading }) => heading) &&
  list.columns.every(({ heading, holds, knownBy, mayBeDesignations, dates }, at) => {
    if (dates === 'ask' || mayBeDesignations) return false;
    if (holds) return knownBy === 'heading' || holds === 'email';
    return !heading || isNeverKept(heading) || !columnValues(list, at).length;
  });

/** Those with something in them that aren't brought in. */
export const leftOutColumns = (list: ReadList): readonly string[] =>
  list.columns
    .filter(({ heading, holds }, at) => heading && (!holds || holds === 'email') && columnValues(list, at).length)
    .map(({ heading }) => heading);

export interface ColumnSaid {
  readonly heading: string;
  readonly choice: string;
  readonly tag: string;
  readonly note: string;
  /** What is wrong in it, said once. */
  readonly problem: string;
}

function leftOutNote({ heading, holds, mayBeDesignations }: Column, values: readonly string[]): string {
  if (mayBeDesignations) {
    const codes = [...new Set(values.flatMap(codesIn))].slice(0, 3);
    return `Looks like designations (${listed(codes)}). Left out unless you choose.`;
  }
  if (!values.length) return 'Empty.';
  if (holds === 'email') return 'Every cell is an email address. FullVision doesn’t keep them.';
  if (isNeverKept(heading)) return 'FullVision doesn’t keep this.';
  if (/note|comment/i.test(heading)) return 'FullVision has no place for notes. Add them as observations.';
  const [first, ...others] = new Set(values);
  return !others.length && values.length > 1 ? `${first} in every row.` : IMPORT_LABELS.aboutLeaveOut;
}

const sayDay = (day: string): string =>
  new Date(`${day}T12:00:00`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });

function dateNote({ dates }: Column, values: readonly string[]): string {
  if (dates === 'ask') return '';
  if (!dates) return 'Year first, or written out.';
  const proof = values.find(value => {
    const parts = value.split(/[/.-]/).map(Number);
    return isNumbers(value) && (parts[dates === 'month' ? 1 : 0] ?? 0) > 12;
  });
  const day = proof && dateIn(proof, dates);
  const order = dates === 'month' ? 'month/day/year' : 'day/month/year';
  return `Read as ${order}${day ? `: ${proof} can only be ${sayDay(day)}` : ''}.`;
}

function noteOf(column: Column, values: readonly string[]): string {
  const { holds, knownBy } = column;
  if (!holds || holds === 'email') return leftOutNote(column, values);
  if (holds === 'fullName') {
    const withComma = values.filter(value => value.includes(',')).length;
    return withComma >= values.length / 2 ? 'Read as Last, First.' : 'Read as First Last.';
  }
  if (holds === 'born') return dateNote(column, values);
  if (holds === 'gender') return 'Suggests pronouns: M he/him, F she/her, X they/them.';
  if (knownBy !== 'guess') return '';
  if (holds === 'pronouns') return 'Every cell is pronouns.';
  if (holds !== 'number') return '';
  const [digits, ...others] = new Set(values.map(value => value.replaceAll(/\D/g, '').length));
  return `${others.length ? 'Numbers' : `${digits}-digit numbers`}, like MyEd’s Pupil #.`;
}

function problemOf({ holds }: Column, { troubles, unnamed }: ImportPlan): string {
  const count = (kind: string) => troubles.filter(({ what }) => what === kind).length;
  if (holds === 'fullName' || holds === 'firstName' || holds === 'lastName')
    return unnamed.length ? `${counted(unnamed.length, 'row has', 'rows have')} no name` : '';
  if (holds === 'number' && count('number'))
    return `${counted(count('number'), 'number is', 'numbers are')} used twice`;
  if (holds === 'born' && count('date')) return counted(count('date'), 'date isn’t real', 'dates can’t be read');
  if (holds === 'designations' && count('code'))
    return counted(count('code'), 'code isn’t a BC code', 'codes aren’t BC codes');
  return '';
}

export const columnsSaid = (list: ReadList, plan: ImportPlan): readonly ColumnSaid[] =>
  list.columns.map((column, at) => {
    const { knownBy, holds } = column;
    const isGuess = knownBy === 'guess' || knownBy === 'place';
    return {
      heading: headingOf(list, at),
      choice: fieldName(holds === 'email' ? null : holds),
      tag:
        !holds || holds === 'email'
          ? ''
          : knownBy === 'heading'
            ? IMPORT_LABELS.read
            : isGuess
              ? IMPORT_LABELS.bestGuess
              : '',
      note: noteOf(column, columnValues(list, at)),
      problem: problemOf(column, plan),
    };
  });

/** Over the columns: where the names and the student numbers come from. */
export function needsSaid(
  list: ReadList,
): readonly { readonly isMet: boolean; readonly name: string; readonly says: string }[] {
  const from = (...held: readonly Held[]) =>
    list.columns.flatMap(({ holds }, at) => (holds && held.includes(holds) ? [headingOf(list, at)] : []));
  const [names, numbers] = [from('firstName', 'lastName', 'fullName'), from('number')];
  return [
    names.length
      ? { isMet: true, name: 'Names', says: `from ${listed(names)} · ${IMPORT_LABELS.isNeeded}` }
      : { isMet: false, name: 'Names', says: `· ${IMPORT_LABELS.chooseColumn}` },
    numbers.length
      ? { isMet: true, name: 'Student Numbers', says: `from ${listed(numbers)} · ${IMPORT_LABELS.numbersHelp}` }
      : { isMet: false, name: IMPORT_LABELS.noNumbers, says: `· ${IMPORT_LABELS.byName}` },
  ];
}
