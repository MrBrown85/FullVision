// Saving reporting terms, to one class or to several, and what a new set of them would change.
import { isSame } from '../data-api/same.ts';
import { may } from './access.ts';
import type { Edits } from './asIf.ts';
import { classEdits, saveEdits } from './asIf.ts';
import type { GradeMove } from './classMoves.ts';
import { gradeMoves } from './classMoves.ts';
import type { ClassId } from './ids.ts';
import { bring, isHere } from './open.ts';
import { layer } from './parts.ts';
import type { TermDates } from './termDates.ts';
import { numberTerms, termsError } from './termDates.ts';

/** What was asked of the teacher before a save: whose grades each class said the terms would change. */
export interface TermsPlan {
  readonly terms: readonly TermDates[];
  /** The class itself, then each in Also Use In. */
  readonly classes: readonly PlannedClass[];
}

interface PlannedClass {
  readonly classId: ClassId;
  /** Null when it couldn't be loaded, so nothing can be said of its grades. It isn't saved. */
  readonly moves: readonly GradeMove[] | null;
}

/** not allowed: it isn't theirs to change. not loaded: it couldn't be read. not taken: the terms have a problem (`termsError`). not tried: the class itself wasn't saved. */
export type TermsRefusal = 'not allowed' | 'not loaded' | 'not taken' | 'not tried';

interface NotSaved {
  readonly classId: ClassId;
  readonly why: TermsRefusal;
  /** What is wrong with the terms, when they were not taken: "Term 1 and Term 2 overlap." */
  readonly problem?: string;
}

export interface TermsAnswer {
  readonly saved: readonly ClassId[];
  readonly notSaved: readonly NotSaved[];
  /** Nothing was saved: grades changed since the question. Ask again with this. */
  readonly askAgain: TermsPlan | null;
}

/** How many of a report's questionnaires are saved. They stay with its number, whatever its dates. */
export interface SavedReports {
  readonly report: number;
  readonly count: number;
}

const editsFor = (classId: ClassId, terms: readonly TermDates[]): Edits =>
  classEdits(classId, { terms: numberTerms(terms) });

/** Whose grades would change: a report shows the year so far at its term's end, and the last end turns IE into F. Null when
    the class isn't here. */
export const movesOfTerms = (classId: ClassId, terms: readonly TermDates[]): readonly GradeMove[] | null =>
  isHere(classId) ? gradeMoves(classId, editsFor(classId, terms)) : null;

/** Has every class here, then works out whose grades these terms would change. Ask with this, then save it: `saveTerms`. */
export async function planTerms(
  classId: ClassId,
  terms: readonly TermDates[],
  also: readonly ClassId[],
): Promise<TermsPlan> {
  const all = [classId, ...also];
  await Promise.all(all.map(id => bring(id).catch(() => undefined))); // one that can't be had has no moves
  return { terms, classes: all.map(id => ({ classId: id, moves: movesOfTerms(id, terms) })) };
}

type Planned = TermsPlan['classes'][number];

function refusalOf({ classId, moves }: Planned, terms: readonly TermDates[]): TermsRefusal | null {
  if (!may(classId, 'manage')) return 'not allowed';
  if (!moves || !isHere(classId)) return 'not loaded';
  return termsError(numberTerms(terms)) ? 'not taken' : null;
}

/** Whether grades would change now that the teacher wasn't asked about. */
const isNews = (now: Planned['moves'], asked: Planned['moves']): boolean => Boolean(now?.length) && !isSame(now, asked);

/** Gives the terms to every class asked about, in one go: all are looked at before any is saved. When other grades would
    change by now, none is, and `askAgain` has the plan to ask about. When the class itself can't be saved, no other is.
    After it, one that can't be saved stops none of the others. */
export function saveTerms({ terms, classes }: TermsPlan): TermsAnswer {
  const looked = classes.map((asked, at) => ({ ...asked, at, why: refusalOf(asked, terms) }));
  const isStopped = Boolean(looked[0]?.why);
  const notSaved = looked.flatMap(({ classId, at, why }) => {
    if (at > 0 && isStopped) return { classId, why: 'not tried' as const };
    if (why === 'not taken') return { classId, why, problem: termsError(numberTerms(terms)) ?? '' };
    return why ? { classId, why } : [];
  });
  if (isStopped) return { saved: [], notSaved, askAgain: null };
  const now = looked.map(({ classId, why }) => ({ classId, moves: why ? null : movesOfTerms(classId, terms) }));
  if (now.some(({ moves }, at) => isNews(moves, classes[at]?.moves ?? null)))
    return { saved: [], notSaved: [], askAgain: { terms, classes: now } };
  const saved = looked.flatMap(({ classId, why }) => (why ? [] : classId));
  for (const id of saved) saveEdits(id, editsFor(id, terms));
  return { saved, notSaved, askAgain: null };
}

/** How many of a report's questionnaires are saved. They stay with its number, whatever its dates. */
export function readSavedReports(classId: ClassId): readonly SavedReports[] {
  const { students, reports } = layer();
  const all = students.list(classId).flatMap(({ id }) => reports.of(classId, id));
  return [1, 2, 3, 4, 5, 6]
    .map(report => ({ report, count: all.filter(each => each.report === report).length }))
    .filter(({ count }) => count > 0);
}
