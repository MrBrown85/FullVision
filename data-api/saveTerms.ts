// Saving reporting terms, to one class or to several, and what a new set of them would change.
import { may } from './access.ts';
import { fieldsOf } from './check.ts';
import { readClassState } from './classes.ts';
import type { GradeMove } from './classMoves.ts';
import { gradeMoves, hasSettings } from './classMoves.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { ensureClassFresh } from '../shared/data-class-bundle.ts';
import { initData } from '../shared/data-class-loading.ts';
import { saveReportingTerms } from '../shared/data-courses-terms.ts';
import { tellData } from '../shared/data-heard.ts';
import { getTermRatings } from '../shared/data-term-ratings.ts';
import { keepUnsaved } from './saving.ts';
import { isSame } from './same.ts';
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

const rowsOf = (terms: readonly TermDates[]) =>
  numberTerms(terms).map(({ number, name, starts, ends }) => ({
    ordinal: number,
    label: name,
    starts_on: starts,
    ends_on: ends,
  }));

const isHere = (classId: ClassId): boolean => ['here', 'offline'].includes(readClassState(classId));

/** Whose grades would change: a report shows the year so far at its term's end, and the last end turns IE into F. Null when
    the class isn't all here. */
export const movesOfTerms = (classId: ClassId, terms: readonly TermDates[]): readonly GradeMove[] | null =>
  isHere(classId) ? gradeMoves(classId, { settings: { reportingTerms: rowsOf(terms) } }) : null;

/** How long reading one class may take, in milliseconds. Its check waits for what is still being sent. */
const READ_FOR = 20_000;

/** Its old copy won't do: with these terms in it already nothing would be sent, though the server has others. */
async function readFromServer(classId: ClassId): Promise<boolean> {
  try {
    await initData(classId);
    if (readClassState(classId) !== 'here') await ensureClassFresh(classId);
    return true;
  } catch {
    return false;
  }
}

/** Whether it was read in time. */
async function isRead(classId: ClassId): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<boolean>(resolve => {
    timer = setTimeout(() => resolve(false), READ_FOR);
  });
  const answer = await Promise.race([readFromServer(classId), late]);
  clearTimeout(timer);
  return answer;
}

/** Reads every class, then works out whose grades these terms would change. The class on the page is read only when it
    isn't all here. Ask with this (`askTerms`), then save it: `saveTerms`. */
export async function planTerms(
  classId: ClassId,
  terms: readonly TermDates[],
  also: readonly ClassId[],
): Promise<TermsPlan> {
  const unread = new Set<ClassId>();
  keepUnsaved(`terms|${classId}`, true);
  try {
    const isReady = readClassState(classId) === 'here' && hasSettings(classId);
    for (const id of isReady ? also : [classId, ...also]) if (!(await isRead(id))) unread.add(id);
  } finally {
    keepUnsaved(`terms|${classId}`, false);
  }
  tellData('data');
  const movesOf = (id: ClassId) => (unread.has(id) ? null : movesOfTerms(id, terms));
  return { terms, classes: [classId, ...also].map(id => ({ classId: id, moves: movesOf(id) })) };
}

function refusalOf({ classId, moves }: PlannedClass, terms: readonly TermDates[]): TermsRefusal | null {
  if (!may(classId, 'manage')) return 'not allowed';
  if (!moves || !isHere(classId) || !hasSettings(classId)) return 'not loaded';
  return termsError(numberTerms(terms)) ? 'not taken' : null;
}

/** Whether grades would change now that the teacher wasn't asked about. */
const isNews = (now: PlannedClass['moves'], asked: PlannedClass['moves']): boolean =>
  Boolean(now?.length) && !isSame(now, asked);

/** Gives the terms to every class asked about, in one go: all are looked at before any is saved. When other grades would
    change by now, none is, and `askAgain` has the plan to ask about. When the class itself can't be saved, no other is.
    After it, one that can't be saved stops none of the others. */
export function saveTerms(plan: TermsPlan): TermsAnswer {
  const { terms, classes } = plan;
  const looked = classes.map((asked, at) => ({ ...asked, at, why: refusalOf(asked, terms) }));
  const isStopped = Boolean(looked[0]?.why);
  const notSaved = looked.flatMap(({ classId, at, why }) => {
    if (at > 0 && isStopped) return { classId, why: 'not tried' as const };
    if (why === 'not taken') return { classId, why, problem: termsError(numberTerms(terms)) ?? '' };
    return why ? { classId, why } : [];
  });
  if (isStopped) return { saved: [], notSaved, askAgain: null };
  const saved = looked.flatMap(({ classId, why }) => (why ? [] : classId));
  const now = looked.map(({ classId, why }) => ({ classId, moves: why ? null : movesOfTerms(classId, terms) }));
  if (now.some(({ moves }, at) => isNews(moves, classes[at]?.moves ?? null)))
    return { saved: [], notSaved: [], askAgain: { terms, classes: now } };
  for (const id of saved) saveReportingTerms(id, rowsOf(terms));
  return { saved, notSaved, askAgain: null };
}

/** How many of a report's questionnaires are saved. They stay with its number, whatever its dates. */
export interface SavedReports {
  readonly report: number;
  readonly count: number;
}

export function readSavedReports(classId: ClassId): readonly SavedReports[] {
  const students = Object.values(fieldsOf(getTermRatings(classId))).map(fieldsOf);
  return [1, 2, 3, 4, 5, 6]
    .map(report => ({ report, count: students.filter(ratings => ratings[`term-${report}`]).length }))
    .filter(({ count }) => count > 0);
}
