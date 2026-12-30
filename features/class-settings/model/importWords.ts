// What Import Roster says: of the file, of each row that needs a look, before it saves, and after.
import type { Counts, ImportPlan, Trouble } from './importPlan.ts';
import { blanksIn, counted, countNew, countPlan, listed } from './importPlan.ts';
import { nameSaid } from './importMatch.ts';
import type { Withdrawn } from '../../../data-api/enrolment.ts';
import type { AskedRow } from './importMatch.ts';
import { IMPORT_LABELS } from './importLabels.ts';

/** "1 new student and 1 new name." */
export function changesSaid(plan: ImportPlan): string {
  const { asked: rows, returning, renamed, updated, missing } = plan;
  const [added, same] = [countNew(plan), rows.filter(({ isSameName }) => isSameName)];
  const parts = [
    added && counted(added, 'new student', 'new students'),
    same.length && counted(same.length, 'name with a different number', 'names with different numbers'),
    returning.length && counted(returning.length, 'withdrawn student', 'withdrawn students'),
    renamed.length && counted(renamed.length, 'new name', 'new names'),
    updated.length && counted(updated.length, 'updated detail', 'updated details'),
  ].filter(part => typeof part === 'string');
  const stay = `${counted(missing.length, 'student', 'students')} in your class aren’t in the file; they stay unless you tick them.`;
  return [parts.length ? `${listed(parts)}.` : 'No changes.', missing.length && stay].filter(Boolean).join(' ');
}

export const readySaid = ({ added }: ImportPlan): string =>
  `Ready to Add ${counted(added.length, 'Student', 'Students')}`;

/** "3 Rows Need a Look" */
export function lookSaid({ troubles, unnamed }: ImportPlan): string {
  const rows = new Set([...asked(troubles), ...unnamed].map(({ line }) => line)).size;
  if (!rows) return '';
  return rows === 1 ? '1 Row Needs a Look' : `${rows} Rows Need a Look`;
}
/** A date that waits is asked about on its column. */
export const asked = (troubles: readonly Trouble[]): readonly Trouble[] =>
  troubles.filter(({ what }) => what !== 'date that waits');

export interface TroubleSaid {
  readonly says: string;
  /** What happens if it isn't fixed. */
  readonly after: string;
  /** The box that fixes it, or null. */
  readonly fix: 'born' | 'number' | null;
}
export function troubleSaid({ what, text, student, with: other }: Trouble, { added }: ImportPlan): TroubleSaid {
  const first = student.preferred || student.firstName || nameSaid(student);
  const isNew = added.some(({ student: { line } }) => line === student.line);
  if (what === 'number')
    return {
      says: `Student number ${text} is also ${other ? nameSaid(other) : 'another student'}’s, in row ${other?.line ?? ''}.`,
      after: isNew
        ? `${first} will be added without one. MyEd has the right number.`
        : `${first}’s number isn’t changed.`,
      fix: 'number',
    };
  if (what === 'code')
    return { says: `“${text}” isn’t a BC designation code, so it’s left out.`, after: '', fix: null };
  const isDate = /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(text) || /[a-z]{3}/i.test(text);
  return {
    says: `Birthday “${text}” ${isDate ? 'isn’t a real date' : 'can’t be read'}.`,
    after: isNew ? `${first} will be added without a birthday.` : `${first}’s birthday isn’t changed.`,
    fix: 'born',
  };
}

export interface FootSaid {
  readonly main: string;
  readonly more: string;
  readonly button: string;
  readonly mayGo: boolean;
}
/** A row with a question on it waits for its answer. */
function waitingSaid({ asked: rows }: ImportPlan): string {
  const [first, ...others] = rows.filter(({ answer }) => !answer).map(({ student }) => student.line);
  if (first === undefined) return '';
  if (!others.length) return `Row ${first} is left out until you choose.`;
  return `${others.length + 1} rows are left out until you choose.`;
}

/** "Withdrawn in October" */
export function withdrawnIn({ when }: Withdrawn): string {
  const day = new Date(when);
  const month = when && !Number.isNaN(day.getTime()) && day.toLocaleDateString('en-CA', { month: 'long' });
  return month ? `Withdrawn in ${month}` : 'Withdrawn';
}

/** Whose name stands over a row that is asked about, and what is said beside it: "Student number 12 in this class, 99 in the
    file.", with "Tobi Okonkwo in this class, Okonkwo in the file." before it where the names differ. */
export function askedSaid({ student, known, isSameName }: AskedRow): { readonly name: string; readonly says: string } {
  const name = isSameName ? known.name : nameSaid(student);
  const here = known.withdrawn ? `(${withdrawnIn(known.withdrawn)})` : 'in this class';
  const says = [
    !isSameName && `${known.name} in this class, ${name} in the file.`,
    known.number && student.number && `Student number ${known.number} ${here}, ${student.number} in the file.`,
  ];
  return { name, says: says.filter(Boolean).join(' ') };
}

/** Before a first list goes in. */
export function footFirst(plan: ImportPlan, className: string, isReady: boolean): FootSaid {
  const { added } = countPlan(plan);
  const [blanks, { unnamed }] = [blanksIn(plan).length, plan];
  const rows =
    unnamed.length === 1
      ? `Row ${unnamed[0]?.line} is left out until it has a name.`
      : `${unnamed.length} rows are left out until they have names.`;
  return {
    main: `${counted(added, 'student', 'students')} will be added to ${className}.`,
    more: [
      blanks && `${blanks} with a blank birthday or number.`,
      unnamed.length && rows,
      isReady && added && IMPORT_LABELS.untick,
    ]
      .filter(Boolean)
      .join(' '),
    button: `Add ${counted(added, 'Student', 'Students')}`,
    mayGo: added > 0,
  };
}
/** Before a class with students changes. */
export function footAgain(plan: ImportPlan): FootSaid {
  const { added, returned, renamed, updated, withdrawn } = countPlan(plan);
  const said = [
    added && `add ${added}`,
    returned && `re-enrol ${returned}`,
    renamed && `rename ${renamed}`,
    updated && `update ${updated}`,
    withdrawn && `withdraw ${withdrawn}`,
  ]
    .filter(Boolean)
    .join(', ');
  const main = said && `${said.charAt(0).toUpperCase()}${said.slice(1)}.`;
  const more = [waitingSaid(plan), !withdrawn && 'No one is withdrawn.', IMPORT_LABELS.nothingChanges]
    .filter(Boolean)
    .join(' ');
  return {
    main: main || IMPORT_LABELS.nothingToChange,
    more: main ? more : waitingSaid(plan),
    button: IMPORT_LABELS.save,
    mayGo: main !== '',
  };
}

/** "26 Students Added to Science 8", or "Roster Updated" and what changed. */
export function doneSaid({ added, returned, renamed, updated, withdrawn }: Counts, className: string) {
  if (added && !returned && !renamed && !updated && !withdrawn)
    return { title: `${counted(added, 'Student', 'Students')} Added to ${className}`, says: '' };
  const parts = [
    added && `${added} added`,
    returned && `${returned} re-enrolled`,
    renamed && `${renamed} renamed`,
    updated && `${updated} updated`,
    withdrawn && `${withdrawn} withdrawn`,
  ].filter(Boolean);
  const says = parts.length ? `${parts.join(', ')}.` : IMPORT_LABELS.nothingChanged;
  return { title: IMPORT_LABELS.rosterUpdated, says };
}

export interface Blank {
  readonly name: string;
  readonly what: 'birthday' | 'student number';
}
/** "2 have a blank to fill in: Kit Marsh's birthday and …" */
export function blanksSaid(blanks: readonly Blank[], students: number): string {
  const each = blanks.map(({ name, what }) => `${name}’s ${what}`);
  const who = blanks.length <= 3 ? `: ${listed(each)}.` : '.';
  return `${students === 1 ? '1 has' : `${students} have`} a blank to fill in${who}`;
}

export function undoneSaid(withdrawn: number, stayed: readonly string[]): string {
  const gone = `${counted(withdrawn, 'student was', 'students were')} withdrawn.`;
  if (!stayed.length) return gone;
  const stay = stayed.length === 1 ? 'stays: they already have' : 'stay: they already have';
  return `${gone} ${listed(stayed)} ${stay} a card, work, scores or observations.`;
}
