// A class list being checked, whole, for a screen in another engine (the Mac's): what the teacher has changed goes in, and
// all the review says comes back. The web draws the same rules part by part (web/ImportReview.tsx).
import { readClassDetails } from '../../../data-api/classDetails.ts';
import { readStudentRows } from '../../../data-api/classStudents.ts';
import { readWithdrawn } from '../../../data-api/enrolment.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { columnsSaid, fieldChoices, isKnown, leftOutColumns, needsSaid } from './importColumns.ts';
import { IMPORT_LABELS } from './importLabels.ts';
import type { AskedRow } from './importMatch.ts';
import { nameSaid } from './importMatch.ts';
import type { ImportPlan } from './importPlan.ts';
import { counted, countNew, listed, maybeNew, planImport } from './importPlan.ts';
import { planSaved } from './importSave.ts';
import type { FootSaid } from './importWords.ts';
import {
  asked,
  askedSaid,
  blanksSaid,
  changesSaid,
  doneSaid,
  footAgain,
  footFirst,
  lookSaid,
  readySaid,
  troubleSaid,
  withdrawnIn,
} from './importWords.ts';
import { rowsIn } from './listCells.ts';
import type { ReadList } from './listColumns.ts';
import { hasNames, readColumnAs, readColumns, setDateOrder } from './listColumns.ts';
import type { Fixes } from './listStudents.ts';

type FixKind = 'name' | 'number' | 'born' | 'pronouns';
type RowAnswer = 'same' | 'new';
type DateFirst = 'month' | 'day';
type ListDetail = 'preferred' | 'pronouns' | 'number' | 'born';

/** A column the teacher read another way: as one of its choices ('' for Don't Import), or its dates the other way round. */
interface ImportReading {
  readonly column: number;
  readonly holds: string;
  readonly dates: DateFirst | null;
}
interface ImportFix {
  readonly line: number;
  readonly what: FixKind;
  readonly text: string;
}
interface ImportTick {
  readonly key: string;
  readonly isOn: boolean;
}
interface ImportAnswer {
  readonly line: number;
  readonly answer: RowAnswer;
}

/** The file, and all the teacher has done to it, in the order they did it. */
export interface ImportAsked {
  readonly classId: ClassId;
  readonly text: string;
  readonly readings: readonly ImportReading[];
  readonly fixes: readonly ImportFix[];
  readonly ticks: readonly ImportTick[];
  readonly answers: readonly ImportAnswer[];
  /** Change What's Kept has been pressed. */
  readonly isChecking: boolean;
}

interface ImportNeed {
  readonly isMet: boolean;
  readonly name: string;
  readonly says: string;
}
interface ImportField {
  readonly id: string;
  readonly name: string;
  readonly note: string;
}
interface ImportFields {
  readonly name: string;
  readonly fields: readonly ImportField[];
}
interface ImportColumnNow {
  readonly heading: string;
  readonly choice: string;
  readonly isOut: boolean;
  readonly tag: string;
  readonly isGuess: boolean;
  readonly note: string;
  readonly problem: string;
  /** Which comes first in its dates has to be said. */
  readonly asksOrder: boolean;
  readonly mayBeDesignations: boolean;
  readonly groups: readonly ImportFields[];
  /** Its first rows. */
  readonly cells: readonly string[];
}
interface ImportAskedRow {
  readonly line: number;
  readonly name: string;
  readonly says: string;
  readonly answer: RowAnswer | null;
}
interface ImportTrouble {
  readonly key: string;
  readonly line: number;
  readonly name: string;
  readonly says: string;
  readonly after: string;
  /** The box that fixes it, and what is typed there. */
  readonly fix: FixKind | null;
  readonly typed: string;
}
interface ImportNewStudent {
  readonly key: string;
  readonly isOn: boolean;
  readonly line: number;
  readonly name: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly preferred: string;
  readonly pronouns: string;
  /** They are only suggested, by Gender, and can be changed. */
  readonly isFromGender: boolean;
  readonly number: string;
  readonly born: string;
}
interface ImportListColumn {
  readonly id: ListDetail;
  readonly name: string;
}
interface ImportDetail {
  readonly name: string;
  /** '' where something is added and nothing replaced. */
  readonly from: string;
  readonly to: string;
}
/** A change that can be unticked. */
interface ImportLine {
  readonly key: string;
  readonly isOn: boolean;
  readonly name: string;
  readonly number: string;
  /** The name they had, or when they were withdrawn. */
  readonly was: string;
  readonly details: readonly ImportDetail[];
}

interface ImportNow {
  readonly title: string;
  /** The class has no students yet, and nobody in the file was withdrawn from it. */
  readonly isFirst: boolean;
  readonly isChecking: boolean;
  /** Before and after the file's name. */
  readonly lead: string;
  readonly aboutFile: string;
  readonly aboutColumns: string;
  readonly needs: readonly ImportNeed[];
  readonly columns: readonly ImportColumnNow[];
  readonly moreRows: string;
  readonly asked: readonly ImportAskedRow[];
  /** Asked about the same way, under New to This Class, and how many its title counts. */
  readonly maybeNew: readonly ImportAskedRow[];
  readonly newCount: number;
  readonly returning: readonly ImportLine[];
  readonly look: string;
  readonly troubles: readonly ImportTrouble[];
  readonly added: readonly ImportNewStudent[];
  readonly listColumns: readonly ImportListColumn[];
  readonly renamed: readonly ImportLine[];
  readonly updated: readonly ImportLine[];
  readonly missing: readonly ImportLine[];
  readonly same: string;
  readonly foot: FootSaid;
}

const ROWS = 4;

function listNow({ text, readings }: ImportAsked): ReadList {
  return readings.reduce(
    (list, { column, holds, dates }) => {
      if (dates) return setDateOrder(list, column, dates);
      const field = fieldChoices(list, column)
        .flatMap(({ choices }) => choices)
        .find(({ id }) => id === holds);
      return readColumnAs(list, column, field?.id ?? null);
    },
    readColumns(rowsIn(text)),
  );
}

/** The last thing typed for each. A box emptied is no fix, but for pronouns, which can be none. */
function fixesNow({ fixes }: ImportAsked): Fixes {
  const now = new Map<number, Partial<Record<FixKind, string>>>();
  for (const { line, what, text } of fixes) {
    const { [what]: _, ...others } = now.get(line) ?? {};
    now.set(line, text !== '' || what === 'pronouns' ? { ...others, [what]: text } : others);
  }
  return now;
}

function read(from: ImportAsked) {
  const { classId } = from;
  const list = listNow(from);
  const fixes = fixesNow(from);
  const [roster, withdrawn] = [readStudentRows(classId, 'lastName'), readWithdrawn(classId)];
  const ticks = new Map(from.ticks.map(({ key, isOn }) => [key, isOn]));
  const answers = new Map(from.answers.map(({ line, answer }) => [line, answer]));
  const plan = planImport(list, fixes, { roster, withdrawn }, ticks, answers);
  // With someone withdrawn in the file, there is more to say than who is added.
  const isFirst = roster.length + plan.returning.length + plan.asked.length === 0;
  const isChecking = from.isChecking || from.readings.length > 0 || !isKnown(list);
  return { list, fixes, plan, isFirst, isChecking, className: readClassDetails(classId)?.name ?? '' };
}
type Read = ReturnType<typeof read>;

function aboutOf({ list, plan, isFirst, isChecking }: Read) {
  if (!isFirst) {
    const how = list.isMyEd ? ' · a MyEducation BC class list, every column read' : ' · every column read';
    return {
      title: IMPORT_LABELS.whatChanges,
      lead: changesSaid(plan),
      aboutFile: `${isChecking ? '' : how} · matched by student number, then by name`,
      aboutColumns: '',
    };
  }
  if (isChecking)
    return {
      title: IMPORT_LABELS.checkHow,
      lead: '',
      aboutFile: `, ${counted(list.rows.length, 'row', 'rows')}. Above each of your columns is what FullVision will do with it. Change any that’s wrong.`,
      aboutColumns: '',
    };
  const left = leftOutColumns(list);
  const band = list.isMyEd ? IMPORT_LABELS.myEdBand : IMPORT_LABELS.readBand;
  return {
    title: readySaid(plan),
    lead: '',
    aboutFile: '',
    aboutColumns: left.length ? `${band} Left out: ${listed(left)}. FullVision doesn’t keep them.` : band,
  };
}

const columnsOf = ({ list, plan }: Read): readonly ImportColumnNow[] =>
  columnsSaid(list, plan).map((said, at) => ({
    ...said,
    isOut: said.choice === IMPORT_LABELS.dontImport,
    isGuess: said.tag === IMPORT_LABELS.bestGuess,
    asksOrder: list.columns[at]?.dates === 'ask',
    mayBeDesignations: list.columns[at]?.mayBeDesignations === true,
    groups: fieldChoices(list, at).map(({ name, choices }) => ({
      name,
      fields: choices.map(({ id, name: field, note }) => ({ id, name: field, note })),
    })),
    cells: list.rows.slice(0, ROWS).map(({ cells }) => cells[at] ?? ''),
  }));

function troublesOf({ plan, fixes }: Read): readonly ImportTrouble[] {
  const typed = (line: number, what: FixKind | null) => (what && fixes.get(line)?.[what]) ?? '';
  return [
    ...plan.unnamed.map(({ line, cells }) => ({
      key: `${line}|name`,
      line,
      name: IMPORT_LABELS.noName,
      says: IMPORT_LABELS.leftOutRow,
      after: cells.join(' · '),
      fix: 'name' as const,
      typed: typed(line, 'name'),
    })),
    ...asked(plan.troubles).map(trouble => {
      const { line, what, text, student } = trouble;
      const said = troubleSaid(trouble, plan);
      return { key: `${line}|${what}|${text}`, line, name: nameSaid(student), ...said, typed: typed(line, said.fix) };
    }),
  ];
}

/** The details the file has for anyone new. */
function listColumnsOf({ added }: ImportPlan): readonly ImportListColumn[] {
  const has = (what: ListDetail) => added.some(({ student }) => student[what]);
  const isSuggested = added.some(({ student }) => student.isFromGender);
  const all: readonly (ImportListColumn & { readonly isHere: boolean })[] = [
    { id: 'preferred', name: IMPORT_LABELS.preferred, isHere: has('preferred') },
    {
      id: 'pronouns',
      name: isSuggested ? IMPORT_LABELS.fromGender : IMPORT_LABELS.pronouns,
      isHere: has('pronouns') || isSuggested,
    },
    { id: 'number', name: IMPORT_LABELS.number, isHere: has('number') },
    { id: 'born', name: IMPORT_LABELS.born, isHere: has('born') },
  ];
  return all.filter(({ isHere }) => isHere).map(({ id, name }) => ({ id, name }));
}

const linesOf = ({ returning, renamed, updated, missing, same }: ImportPlan) => ({
  returning: returning.map(({ key, isOn, student }) => ({
    key,
    isOn,
    name: student.name,
    number: student.number,
    was: withdrawnIn(student),
    details: [],
  })),
  renamed: renamed.map(({ key, isOn, row, student }) => ({
    key,
    isOn,
    name: nameSaid(student),
    number: row.number,
    was: row.fullName,
    details: [],
  })),
  updated: updated.map(({ key, isOn, row, details }) => ({
    key,
    isOn,
    name: row.fullName,
    number: '',
    was: '',
    details: details.map(({ name, from, to }) => ({ name, to, from: to.startsWith('+') ? '' : from || 'blank' })),
  })),
  missing: missing.map(({ key, isOn, row }) => ({
    key,
    isOn,
    name: row.fullName,
    number: row.number,
    was: '',
    details: [],
  })),
  same: same ? `${counted(same, 'student', 'students')}, no changes` : '',
});

const askedNow = (row: AskedRow): ImportAskedRow => ({ line: row.student.line, ...askedSaid(row), answer: row.answer });

/** All the review shows. */
export function readImport(from: ImportAsked): ImportNow {
  const now = read(from);
  const { list, plan, isFirst, isChecking, className } = now;
  const foot = isFirst ? footFirst(plan, className, !isChecking) : footAgain(plan);
  return {
    ...aboutOf(now),
    isFirst,
    isChecking,
    needs: needsSaid(list),
    columns: columnsOf(now),
    moreRows: list.rows.length > ROWS ? `and ${counted(list.rows.length - ROWS, 'more row', 'more rows')}` : '',
    asked: plan.asked.filter(({ isSameName }) => isSameName).map(askedNow),
    maybeNew: maybeNew(plan).map(askedNow),
    newCount: countNew(plan),
    look: lookSaid(plan),
    troubles: troublesOf(now),
    added: plan.added.map(({ key, isOn, student }) => {
      const { codes: _, ...said } = student;
      return { key, isOn, name: nameSaid(student), ...said };
    }),
    listColumns: listColumnsOf(plan),
    ...linesOf(plan),
    foot: { ...foot, mayGo: foot.mayGo && hasNames(list) },
  };
}

interface ImportDone {
  readonly title: string;
  readonly says: string;
  /** Who has a blank to fill in. '' for nobody. */
  readonly blanks: string;
  readonly blankIds: readonly StudentId[];
  readonly addedIds: readonly StudentId[];
}

/** Saves what is ticked, all at once. Null when it couldn't. */
export function importSaved(from: ImportAsked): ImportDone | null {
  const { plan, list, className } = read(from);
  const imported = hasNames(list) ? planSaved(from.classId, plan) : null;
  if (!imported) return null;
  const { counts, added, blanks } = imported;
  const blankIds = [...new Set(blanks.map(({ id }) => id))];
  return {
    ...doneSaid(counts, className),
    blanks: blanks.length ? blanksSaid(blanks, blankIds.length) : '',
    blankIds,
    addedIds: added.map(({ id }) => id),
  };
}
