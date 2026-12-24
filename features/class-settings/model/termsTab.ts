// What the Reporting Terms tab shows of a draft (termsDraft.ts): the saved terms as tiles, or the rows open to change.
import { may } from '../../../data-api/access.ts';
import { kept } from '../../../data-api/changes.ts';
import { readClass, readOtherClasses, readClassState, readTerms } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readSavedReports } from '../../../data-api/saveTerms.ts';
import type { TermDates, YearPart } from '../../../data-api/termDates.ts';
import { mostTerms, numberTerms, schoolOf, termsError, todayFor } from '../../../data-api/termDates.ts';
import type { DatesFrom } from './datesFrom.ts';
import { readDatesFrom } from './datesFrom.ts';
import { LABELS } from './labels.ts';
import { isCountable } from './moves.ts';
import type { TermProblem } from './termProblem.ts';
import { daysShown, termProblem } from './termProblem.ts';
import type { StartWith, TermsDraft, TermsFrom } from './termsDraft.ts';
import { isOwnDates, wholeYearOf } from './termsDraft.ts';
import type { TermStrip } from './termStrip.ts';
import { termStrip } from './termStrip.ts';

interface TermTile {
  readonly name: string;
  readonly dates: string;
  /** "Nov report card". '' for none. */
  readonly report: string;
}
interface PartChoice {
  readonly id: YearPart;
  readonly name: string;
}
interface StartChoice {
  readonly id: StartWith;
  readonly name: string;
}
interface AlsoClass {
  readonly classId: ClassId;
  readonly name: string;
  readonly isOn: boolean;
}

export interface TermsTab {
  /** The class hasn't loaded, or couldn't. Without its terms the tab can't say it has none. */
  readonly isWaiting: boolean;
  readonly canChange: boolean;
  /** Tiles, with Edit Dates under them, while nothing is being changed. Empty when the rows are open. */
  readonly tiles: readonly TermTile[];
  /** The rows open are the teacher's own dates. */
  readonly isOwn: boolean;
  /** Null among the teacher's own dates, which have Start With instead. */
  readonly from: DatesFrom | null;
  /** This Class Runs. Empty for dates typed by hand, which belong to no part of the year. */
  readonly parts: readonly PartChoice[];
  readonly partHint: string;
  readonly startWith: readonly StartChoice[];
  readonly problem: TermProblem | null;
  readonly strip: TermStrip | null;
  /** What becomes of the reports already saved. */
  readonly kept: readonly string[];
  readonly also: readonly AlsoClass[];
  readonly alsoHint: string;
  /** Under the terms: which reports they are, or what is wrong. */
  readonly foot: string;
  readonly canAdd: boolean;
  readonly canSave: boolean;
  readonly canCancel: boolean;
}

/** What `startTerms` and the rest of termsDraft.ts start from. */
export const readTermsFrom = kept((classId: ClassId): TermsFrom => ({
  saved: readTerms(classId),
  today: todayFor(classId),
}));

export const PARTS: readonly PartChoice[] = [
  { id: 'full', name: LABELS.fullYear },
  { id: 's1', name: LABELS.semesterOne },
  { id: 's2', name: LABELS.semesterTwo },
];
const PART_HINTS: Readonly<Record<YearPart, string>> = {
  full: '',
  s1: LABELS.semesterOneHint,
  s2: LABELS.semesterTwoHint,
};
const STARTS: readonly StartChoice[] = [
  { id: 'current', name: LABELS.thisClassDates },
  { id: 'quarters', name: LABELS.fourTerms },
  { id: 'trimesters', name: LABELS.threeTerms },
  { id: 'semesters', name: LABELS.twoSemesters },
  { id: 'blank', name: LABELS.blank },
];

/** "Report 1–4 on the Reporting page match these terms." Or what the data layer won't take. */
export function reportsSaid(terms: readonly TermDates[]): string {
  const numbered = numberTerms(terms);
  const problem = termsError(numbered);
  if (problem) return problem;
  const [first, last] = [numbered[0]?.number, numbered.at(-1)?.number];
  if (first === undefined || last === undefined) return LABELS.noTerms;
  if (numbered.length === 1) return `Report ${first} on the Reporting page matches these terms.`;
  const isRun = last - first === numbered.length - 1;
  const numbers = isRun ? `${first}–${last}` : numbered.map(({ number }) => number).join(', ');
  return `Report ${numbers} on the Reporting page match these terms.`;
}

/** A report's questionnaires stay with its number: hidden when no term has it, and under other dates when they move. */
function reportsKept(classId: ClassId, terms: readonly TermDates[]): readonly string[] {
  const now = numberTerms(terms);
  return readSavedReports(classId).flatMap(({ report, count }) => {
    const reports = `${count} saved ${count === 1 ? 'report' : 'reports'}`;
    const term = now.find(({ number }) => number === report);
    if (!term)
      return `Report ${report} has ${reports}. They stay saved and come back if this class has a Term ${report} again.`;
    const was = readTerms(classId).find(({ number }) => number === report);
    if (!was || (term.ends >= was.starts && term.starts <= was.ends)) return [];
    const [verb, name] = [count === 1 ? 'was' : 'were', term.name || `Term ${report}`];
    return `Report ${report}’s ${reports} ${verb} written for ${daysShown(was)}. They will show under ${name} (${daysShown(term)}).`;
  });
}

function tilesOf(terms: readonly TermDates[]): readonly TermTile[] {
  const numbered = numberTerms(terms);
  const reports = schoolOf(numbered)?.reports ?? [];
  return numbered.map((term, at) => ({
    name: term.name || `Term ${term.number}`,
    dates: daysShown(term),
    report: reports[at] ?? '',
  }));
}

const alsoOf = (classId: ClassId, { terms, also }: TermsDraft): readonly AlsoClass[] =>
  terms.length ? readOtherClasses(classId).map(({ id, name }) => ({ classId: id, name, isOn: also.includes(id) })) : [];

/** The classes Save Terms goes to besides this one. With no terms left there is nothing to give them. */
export const alsoSaved = (classId: ClassId, draft: TermsDraft): readonly ClassId[] =>
  alsoOf(classId, draft).flatMap(each => (each.isOn ? each.classId : []));

/** Null when it isn't one of the teacher's classes. */
export function readTermsTab(classId: ClassId, draft: TermsDraft): TermsTab | null {
  if (!readClass(classId)) return null;
  const { saved, today } = readTermsFrom(classId);
  const { terms } = draft;
  const isClosed = terms.length > 0 && !draft.isChanged && !draft.isOpen && !draft.isOwn;
  const isOwn = !isClosed && isOwnDates(draft);
  const hasParts = !terms.length || wholeYearOf(terms, today) !== null;
  const also = isClosed ? [] : alsoOf(classId, draft);
  const isAlso = also.some(({ isOn }) => isOn);
  const rule = isClosed ? (schoolOf(numberTerms(terms))?.endRule ?? '') : '';
  return {
    isWaiting: !terms.length && !draft.isChanged && !isCountable(readClassState(classId)),
    canChange: may(classId, 'manage'),
    tiles: isClosed ? tilesOf(terms) : [],
    isOwn,
    from: isOwn ? null : readDatesFrom(classId, draft, today),
    parts: hasParts ? PARTS : [],
    partHint: hasParts ? PART_HINTS[draft.part] : '',
    startWith: isOwn ? STARTS.filter(({ id }) => id !== 'current' || saved.length > 0) : [],
    problem: termProblem(terms),
    strip: isClosed ? null : termStrip(terms),
    kept: isClosed ? [] : reportsKept(classId, terms),
    also,
    alsoHint: isAlso ? LABELS.alsoHint : '',
    foot: [rule, reportsSaid(terms)].filter(Boolean).join(' '),
    canAdd: (terms.length > 0 || isOwn) && terms.length < mostTerms(),
    canSave: (draft.isChanged || isAlso) && !termsError(numberTerms(terms)),
    canCancel: saved.length > 0 || draft.isOwn || draft.isChanged,
  };
}

/** Reporting Terms for a class being made: Create Class saves them. */
export function newTermsTab(draft: TermsDraft, today: string): TermsTab {
  const { terms } = draft;
  const isOwn = draft.isOwn || (terms.length > 0 && isOwnDates(draft));
  return {
    isWaiting: false,
    canChange: true,
    tiles: [],
    isOwn,
    from: isOwn ? null : readDatesFrom('none', draft, today),
    parts: [],
    partHint: '',
    startWith: isOwn ? STARTS.filter(({ id }) => id !== 'current') : [],
    problem: termProblem(terms),
    strip: termStrip(terms),
    kept: [],
    also: [],
    alsoHint: '',
    foot: terms.length ? reportsSaid(terms) : '',
    canAdd: (terms.length > 0 || isOwn) && terms.length < mostTerms(),
    canSave: false,
    canCancel: draft.isOwn,
  };
}

/** "Fraser Heights Secondary, 4 terms" */
export function termsSummary({ terms }: TermsDraft): string {
  if (!terms.length) return LABELS.noTermsYet;
  const count = `${terms.length} ${terms.length === 1 ? 'term' : 'terms'}`;
  return `${schoolOf(numberTerms(terms))?.name ?? 'Your own dates'}, ${count}`;
}
