// Marks as the grade math reads them (shared/calc.ts): each student's entries, and each mark's status.
import type { Held, Json, MarkState } from './change.ts';
import type { AssessmentId } from './ids.ts';

/** What the grade math's entries need to know of a piece of work. */
export interface WorkForMath {
  readonly id: AssessmentId;
  readonly date: string;
  readonly scoring: 'levels' | 'points' | 'complete' | 'reading';
  readonly competencies: readonly string[];
}

/** A criterion, a competency, or 'overall': the grade math tells them apart itself. */
type Row = string;

interface Entry {
  readonly assessmentId: AssessmentId;
  readonly tagId: Row;
  readonly date: string;
  /** Levels: 0 is no level. Points and Complete/Incomplete: null is no score, and 0 is one. */
  readonly score: number | null;
  readonly mod?: number;
  readonly outOf?: number;
  readonly note?: string;
  readonly critNote?: string;
}

interface ForMath {
  readonly scores: Readonly<Record<string, readonly Entry[]>>;
  readonly statuses: Readonly<Record<string, string>>;
}

const OVERALL = 'overall';
const STATUSES = new Map([
  ['missing', 'NS'],
  ['excused', 'EXC'],
  ['late', 'LATE'],
]);

const field = (put: Json, name: string): Json | undefined =>
  typeof put === 'object' && put ? Object.entries(put).find(([key]) => key === name)?.[1] : undefined;

function numberIn(put: Json, name: string): number | null {
  const value = field(put, name);
  return typeof value === 'number' ? value : null;
}

const wordsOf = (parts: readonly Held[], part: Held['part']): string => {
  const put = parts.find(held => held.part === part)?.put;
  return typeof put === 'string' ? put : '';
};

/** One score, counting for every competency on the work: it is kept once, whichever of them a screen shows. */
function scoreEntries({ id, date, competencies }: WorkForMath, parts: readonly Held[]): readonly Entry[] {
  const put = parts.find(held => held.part === 'score')?.put ?? null;
  const complete = field(put, 'complete');
  const score = typeof complete === 'boolean' ? Number(complete) : numberIn(put, 'points');
  const outOf = numberIn(put, 'outOf');
  if (score === null) return [];
  const rows = competencies.length ? competencies : [OVERALL];
  return rows.map(tagId => ({ assessmentId: id, tagId, date, score, ...(outOf && { outOf }) }));
}

const rowOf = (held: Held): Row => held.criterion ?? held.competency ?? OVERALL;

/** One entry for each row with a level or a comment of its own. */
function levelEntries({ id, date }: WorkForMath, parts: readonly Held[]): readonly Entry[] {
  const held = parts.filter(({ part }) => part === 'level' || part === 'line');
  return [...new Set(held.map(rowOf))].map(tagId => {
    const own = held.filter(each => rowOf(each) === tagId);
    const put = own.find(({ part }) => part === 'level')?.put ?? null;
    const [mod, critNote] = [numberIn(put, 'sign'), wordsOf(own, 'line')];
    const score = numberIn(put, 'level') ?? 0;
    return { assessmentId: id, tagId, date, score, ...(mod && { mod }), ...(critNote && { critNote }) };
  });
}

function entriesOf(work: WorkForMath, parts: readonly Held[]): readonly Entry[] {
  const isLevels = work.scoring === 'levels';
  const entries = isLevels ? levelEntries(work, parts) : scoreEntries(work, parts);
  const note = wordsOf(parts, 'comment');
  if (!note) return entries;
  // A comment with no score beside it still needs an entry to be read from.
  const alone = { assessmentId: work.id, tagId: OVERALL, date: work.date, score: isLevels ? 0 : null };
  return (entries.length ? entries : [alone]).map(entry => ({ ...entry, note }));
}

/**
 * A class's marks for the grade math. `returned`: only what each student has been given, so a Draft is never in it.
 * Missing, Excused and Late are never Drafts: they are the same in both.
 */
export function marksForMath(
  works: readonly WorkForMath[],
  marks: Readonly<Record<string, MarkState>>,
  which: 'all' | 'returned',
): ForMath {
  const workById = new Map<string, WorkForMath>(works.map(work => [work.id, work]));
  const scores: Record<string, Entry[]> = {};
  const statuses: Record<string, string> = {};
  for (const [key, { parts, returned }] of Object.entries(marks)) {
    const [student = '', workId = ''] = key.split('/');
    const work = workById.get(workId);
    if (!work || work.scoring === 'reading') continue;
    const now = Object.values(parts);
    const status = STATUSES.get(wordsOf(now, 'status'));
    if (status) statuses[`${student}:${workId}`] = status;
    const entries = entriesOf(work, which === 'all' ? now : (returned.given ?? []));
    if (entries.length) (scores[student] ??= []).push(...entries);
  }
  return { scores, statuses };
}
