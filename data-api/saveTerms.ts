// Saving reporting terms, to one class or to several, and what a new set of them would change.
import { may } from './access.ts';
import { fieldsOf } from './check.ts';
import { readClassState } from './classes.ts';
import type { GradeMove } from './gradeMoves.ts';
import { gradeMoves } from './gradeMoves.ts';
import type { ClassId } from './ids.ts';
import { getTermRatings, initData, saveReportingTerms, tellData } from './layer.ts';
import { keepUnsaved } from './saving.ts';
import type { TermDates } from './termDates.ts';
import { numberTerms } from './termDates.ts';

/** not allowed: it isn't theirs to change. not loaded: it couldn't be read, so it was left as it is. not taken: the
    terms have a problem (`termsError`). */
export type TermsRefusal = 'not allowed' | 'not loaded' | 'not taken';
interface NotSaved {
  readonly classId: ClassId;
  readonly why: TermsRefusal;
}
export interface TermsAnswer {
  readonly saved: readonly ClassId[];
  readonly notSaved: readonly NotSaved[];
}

const rowsOf = (terms: readonly TermDates[]) =>
  numberTerms(terms).map(({ number, name, starts, ends }) => ({
    ordinal: number,
    label: name,
    starts_on: starts,
    ends_on: ends,
  }));

function saveOne(classId: ClassId, terms: readonly TermDates[]): TermsRefusal | null {
  if (!may(classId, 'manage')) return 'not allowed';
  const state = readClassState(classId);
  if (state !== 'here' && state !== 'offline') return 'not loaded';
  return saveReportingTerms(classId, rowsOf(terms)) ? 'not taken' : null;
}

/** As today's: each is read fresh first, so its save sends its terms and nothing else. */
async function saveOther(classId: ClassId, terms: readonly TermDates[]): Promise<TermsRefusal | null> {
  try {
    await initData(classId);
  } catch {
    return 'not loaded';
  }
  return saveOne(classId, terms);
}

/** Gives the class these terms, then each class in `also`. One that can't be saved stops none of the others. */
export async function saveTerms(
  classId: ClassId,
  terms: readonly TermDates[],
  also: readonly ClassId[],
): Promise<TermsAnswer> {
  const saved: ClassId[] = [];
  const notSaved: NotSaved[] = [];
  const note = (id: ClassId, why: TermsRefusal | null) => (why ? notSaved.push({ classId: id, why }) : saved.push(id));
  note(classId, saveOne(classId, terms));
  if (notSaved.length) return { saved, notSaved };
  // Leaving now would leave out the classes still to come, so it asks first.
  keepUnsaved(`terms|${classId}`, also.length > 0);
  for (const other of also) note(other, await saveOther(other, terms));
  keepUnsaved(`terms|${classId}`, false);
  if (also.length) tellData('data');
  return { saved, notSaved };
}

/** Whose grades would change: a report shows the year so far at its term's end, and the last end turns IE into F. */
export const movesOfTerms = (classId: ClassId, terms: readonly TermDates[]): readonly GradeMove[] =>
  gradeMoves(classId, { settings: { reportingTerms: rowsOf(terms) } });

/** How many of a report's questionnaires are saved. They stay with its number, whatever its dates. */
export interface SavedReports {
  readonly report: number;
  readonly count: number;
}

export function readSavedReports(classId: ClassId): readonly SavedReports[] {
  const students = Object.values(fieldsOf(getTermRatings(classId))).map(fieldsOf);
  return [1, 2, 3, 4, 5, 6]
    .map(report => ({ report, count: students.filter(ratings => ratings[String(report)]).length }))
    .filter(({ count }) => count > 0);
}
