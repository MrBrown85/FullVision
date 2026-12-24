// Saving reporting terms, to one class or to several, and what a new set of them would change.
import { may } from './access.ts';
import { fieldsOf } from './check.ts';
import { readClassState } from './classes.ts';
import type { GradeMove } from './gradeMoves.ts';
import { gradeMoves } from './gradeMoves.ts';
import type { ClassId } from './ids.ts';
import { ensureClassFresh, getTermRatings, initData, saveReportingTerms, tellData } from './layer.ts';
import { isOffline, keepUnsaved } from './saving.ts';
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

/** How long a class's check may take, in milliseconds. It waits for what is still being sent. */
const CHECK_FOR = 20_000;

/** Whether another class is here as the server has it. Its old copy won't do: with these terms in it already nothing would
    be sent, though the server has others. */
async function readFresh(classId: ClassId): Promise<boolean> {
  try {
    await initData(classId);
    if (readClassState(classId) === 'here' || isOffline()) return true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<boolean>(resolve => {
      timer = setTimeout(() => resolve(false), CHECK_FOR);
    });
    const isFresh: unknown = await Promise.race([ensureClassFresh(classId), late]);
    clearTimeout(timer);
    return isFresh === true;
  } catch {
    return false;
  }
}

/** Gives the class these terms, and each class in `also`. All are read before any is saved, so leaving in between leaves
    none half done. One that can't be saved stops none of the others. */
export async function saveTerms(
  classId: ClassId,
  terms: readonly TermDates[],
  also: readonly ClassId[],
): Promise<TermsAnswer> {
  const saved: ClassId[] = [];
  const notSaved: NotSaved[] = [];
  const note = (id: ClassId, why: TermsRefusal | null) => (why ? notSaved.push({ classId: id, why }) : saved.push(id));
  const unread = new Set<ClassId>();
  keepUnsaved(`terms|${classId}`, also.length > 0);
  try {
    if (may(classId, 'manage')) for (const id of also) if (!(await readFresh(id))) unread.add(id);
    note(classId, saveOne(classId, terms));
    if (saved.length) for (const id of also) note(id, unread.has(id) ? 'not loaded' : saveOne(id, terms));
  } finally {
    keepUnsaved(`terms|${classId}`, false);
  }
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
