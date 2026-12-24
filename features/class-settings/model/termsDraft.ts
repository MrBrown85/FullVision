// The Reporting Terms tab as it is being changed. Each thing a teacher can press or type answers with the draft after it.
// Nothing is saved until Save Terms. Cancel, and coming back to the tab, start again from `startTerms`.
import type { Term } from '../../../data-api/classes.ts';
import { readTerms } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toClassId } from '../../../data-api/ids.ts';
import type { TermDates, YearPart } from '../../../data-api/termDates.ts';
import { mostTerms, numberTerms, partOfYear, schoolOf, schoolTerms, termsOfPart } from '../../../data-api/termDates.ts';
import { LAYOUTS, layoutTerms } from './termLayouts.ts';
import type { TermField } from './termProblem.ts';

/** Start With: the class's own dates, a layout, or one empty term. */
export type StartWith = 'current' | 'quarters' | 'trimesters' | 'semesters' | 'blank';

export interface TermsDraft {
  readonly terms: readonly TermDates[];
  readonly part: YearPart;
  /** Picked in Dates From and not used yet: a school's id, `class:` and a class's, or '' for none. */
  readonly picked: string;
  /** The rows are open. Closed, saved terms show as tiles. */
  readonly isOpen: boolean;
  /** Create New's: the teacher's own dates. */
  readonly isOwn: boolean;
  readonly start: StartWith;
  /** Also Use In. */
  readonly also: readonly ClassId[];
  readonly isChanged: boolean;
}

/** What a draft is of: the terms it starts from, and today where the class is. */
export interface TermsFrom {
  readonly saved: readonly Term[];
  readonly today: string;
}

const CLASS = 'class:';
export const pickOfClass = (classId: ClassId): string => `${CLASS}${classId}`;
/** Null for a school. */
export const classPicked = (pick: string): ClassId | null =>
  pick.startsWith(CLASS) ? toClassId(pick.slice(CLASS.length)) : null;

/** The whole year these were cut from, a school's or a layout's. Null for dates typed by hand. */
export function wholeYearOf(terms: readonly TermDates[], today: string): readonly Term[] | null {
  if (!terms.length) return null;
  const isFrom = (whole: readonly Term[]) =>
    terms.every(({ number, starts, ends }) => {
      const of = whole.find(term => term.number === number);
      return of?.starts === starts && of.ends === ends;
    });
  return schoolOf(terms)?.whole ?? LAYOUTS.map(layout => layoutTerms(layout, today)).find(isFrom) ?? null;
}

const partOf = (terms: readonly TermDates[], today: string): YearPart => {
  const whole = wholeYearOf(terms, today);
  return whole ? partOfYear(terms, whole) : 'full';
};

export function startTerms(from: TermsFrom): TermsDraft {
  const { saved, today } = from;
  return {
    terms: saved,
    part: partOf(saved, today),
    picked: '',
    isOpen: false,
    isOwn: false,
    start: 'current',
    also: [],
    isChanged: false,
  };
}

/** Whether the rows open are the teacher's own dates, which belong to no school. */
export const isOwnDates = ({ terms, isOwn }: TermsDraft): boolean =>
  isOwn || (terms.length > 0 && !schoolOf(numberTerms(terms)));

/** What Dates From shows as chosen: what was picked, else the school the dates are from, else 'own'. '' for no terms. */
export const datesFrom = ({ picked, terms }: TermsDraft): string =>
  picked || (terms.length ? (schoolOf(numberTerms(terms))?.id ?? 'own') : '');

/** Edit Dates. */
export const editTerms = (draft: TermsDraft): TermsDraft => ({ ...draft, isOwn: isOwnDates(draft), isOpen: true });

const asSaved = (terms: readonly TermDates[]): string =>
  JSON.stringify(numberTerms(terms).map(({ number, name, starts, ends }) => [number, name, starts, ends]));

/** Start With. */
export function startTermsWith(draft: TermsDraft, start: StartWith, from: TermsFrom): TermsDraft {
  const { saved, today } = from;
  const terms =
    start === 'current'
      ? saved
      : start === 'blank'
        ? [{ number: null, name: 'Term 1', starts: '', ends: '' }]
        : termsOfPart(layoutTerms(start, today), draft.part);
  return { ...draft, start, terms, part: partOf(terms, today), isChanged: asSaved(terms) !== asSaved(saved) };
}

/** Create New: a copy of the class's dates, or four terms when it has none. */
export function newTerms(draft: TermsDraft, from: TermsFrom): TermsDraft {
  const start = from.saved.length ? 'current' : 'quarters';
  return startTermsWith({ ...draft, isOwn: true, isOpen: true, picked: '' }, start, from);
}

/** This Class Runs. With no terms yet it waits for a school's dates. */
export function chooseYearPart(draft: TermsDraft, part: YearPart, today: string): TermsDraft {
  if (part === draft.part) return draft;
  if (!draft.terms.length) return { ...draft, part };
  const whole = wholeYearOf(draft.terms, today);
  const terms = whole ? termsOfPart(whole, part) : [];
  return terms.length ? { ...draft, terms, part, isChanged: true } : draft;
}

/** Dates From. Another class's are read fresh first (`readClassAgain`). */
export const pickDatesFrom = (draft: TermsDraft, picked: string): TermsDraft => ({ ...draft, picked });

/** The dates the choice in Dates From would give. Null for the class's own, and when there are none to give. */
export function datesOffered(draft: TermsDraft, today: string): readonly Term[] | null {
  const chosen = datesFrom(draft);
  const other = classPicked(chosen);
  if (other) return readTerms(other).length ? numberTerms(readTerms(other)) : null;
  const whole = schoolTerms(chosen, today);
  return whole && termsOfPart(whole, draft.part);
}

/** Use These Dates, and Use or Replace With This School's Dates. */
export function useDates(draft: TermsDraft, today: string): TermsDraft {
  const terms = datesOffered(draft, today);
  if (!terms) return draft;
  const isClass = classPicked(datesFrom(draft)) !== null;
  if (isClass) return { ...draft, terms, part: 'full', isOwn: true, picked: '', isChanged: true };
  return { ...draft, terms, isOwn: false, isChanged: true };
}

/** + Add Term: it starts the day after the last one ends. */
export function addTerm(draft: TermsDraft): TermsDraft {
  if (draft.terms.length >= mostTerms()) return draft;
  const last = draft.terms.at(-1)?.ends;
  const next = last ? new Date(Date.parse(`${last}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : '';
  const added = { number: null, name: `Term ${draft.terms.length + 1}`, starts: next, ends: '' };
  return { ...draft, terms: [...draft.terms, added], isChanged: true };
}

export const removeTerm = (draft: TermsDraft, at: number): TermsDraft => ({
  ...draft,
  terms: draft.terms.filter((_, each) => each !== at),
  isChanged: true,
});

export const typeTerm = (draft: TermsDraft, at: number, field: TermField, typed: string): TermsDraft => ({
  ...draft,
  terms: draft.terms.map((term, each) => (each === at ? { ...term, [field]: typed } : term)),
  isChanged: true,
});

/** Also Use In. */
export const pressAlso = (draft: TermsDraft, classId: ClassId): TermsDraft => ({
  ...draft,
  also: draft.also.includes(classId) ? draft.also.filter(id => id !== classId) : [...draft.also, classId],
});
