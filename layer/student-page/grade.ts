// A returned copy of a mark as a student's page reads a grade, with only what the work is marked by now
// (database/functions/student-grade.sql): a row since taken off its rubric, or a competency off the class, is left out.
import type { Held, Json } from '../change.ts';
import type { Rubrics } from '../rubrics.ts';
import { amount, text, whole } from '../reads.ts';
import type { Listed, PageOf } from './listed.ts';

export type Rubric = NonNullable<ReturnType<Rubrics['read']>>;
type Reply = Readonly<Record<string, Json>>;

/** The rubric the work is marked on, or null. */
export const rubricOf = ({ parts, classId }: PageOf, { rubric, scoring }: Listed): Rubric | null =>
  rubric && scoring === 'levels' ? parts.rubrics.read(classId, rubric) : null;

const putIn = (held: readonly Held[], part: Held['part']) => held.find(each => each.part === part)?.put;

/** One row or competency: its level and what was written on it. Null: nothing was. */
function entryOf(held: readonly Held[], isRow: boolean): Reply | null {
  const parts = isRow ? ['level', 'line', 'beyond', 'own'] : ['level', 'line'];
  if (!held.some(({ part }) => parts.includes(part))) return null;
  const level = whole(putIn(held, 'level'));
  const own = putIn(held, 'own');
  return {
    value: amount(level?.level),
    modifier: amount(level?.sign) ?? 0,
    comment: putIn(held, 'line') ?? null,
    ...(isRow && { beyond: putIn(held, 'beyond') ?? null }),
    ...(isRow && own !== undefined && { own }),
  };
}

const entriesOf = (rows: readonly (readonly [string, Reply | null])[]): Reply =>
  Object.fromEntries(rows.flatMap(([id, entry]) => (entry ? [[id, entry]] : [])));

function valueOf({ scoring }: Listed, given: readonly Held[], isOnRows: boolean) {
  const score = whole(putIn(given, 'score'));
  if (scoring === 'points') return amount(score?.points);
  if (scoring === 'complete') return typeof score?.complete === 'boolean' ? Number(score.complete) : null;
  return isOnRows ? null : amount(wholeLevel(given)?.level);
}
const isOnRow = ({ criterion, competency }: Held): boolean => Boolean(criterion ?? competency);
const wholeLevel = (given: readonly Held[]) => whole(given.find(each => each.part === 'level' && !isOnRow(each))?.put);

/** Null: nothing to show. */
export function gradeShown(work: Listed, rubric: Rubric | null, given: readonly Held[]): Reply | null {
  const isByCompetency = !rubric && work.scoring === 'levels';
  const tags = isByCompetency
    ? work.competencies.map(
        id =>
          [
            id,
            entryOf(
              given.filter(({ competency }) => competency === id),
              false,
            ),
          ] as const,
      )
    : [];
  const rows = (rubric?.rows ?? []).map(
    ({ id, origin }) =>
      [
        id,
        entryOf(
          given.filter(({ criterion }) => criterion === origin),
          true,
        ),
      ] as const,
  );
  const ticked = given.flatMap(({ part, checkbox }) => (part === 'tick' && checkbox ? [checkbox] : []));
  const boxes = (rubric?.rows ?? []).flatMap(row => row.boxes).filter(({ origin }) => ticked.includes(origin));
  // One level for the whole work, only while no row or competency has its own.
  const isOnRows = !isByCompetency || given.some(each => ['level', 'line'].includes(each.part) && isOnRow(each));
  const value = valueOf(work, given, isOnRows);
  const comment = putIn(given, 'comment') ?? null;
  const [byTag, byRow] = [entriesOf(tags), entriesOf(rows)];
  const checks = boxes.map(({ id }) => text(id)).sort();
  const isBare = value === null && comment === null && !checks.length;
  if (isBare && !Object.keys(byTag).length && !Object.keys(byRow).length) return null;
  const outOf = work.scoring === 'points' && value !== null ? amount(whole(putIn(given, 'score'))?.outOf) : null;
  const modifier = isOnRows ? 0 : (amount(wholeLevel(given)?.sign) ?? 0);
  return {
    v: 1,
    value,
    modifier,
    comment,
    tags: byTag,
    criteria: byRow,
    checks,
    ...(outOf !== null && { out_of: outOf }),
  };
}

const WORDS: Readonly<Record<string, string>> = { missing: 'NS', excused: 'EXC', late: 'LATE' };

/** As it was last given to them. Missing hides it at once; Excused keeps it. */
export function gradeGiven(page: PageOf, work: Listed): Reply {
  const { parts, returned } = page.mark(work.id);
  const status = text(parts['status/']?.put);
  const has = work.scoring === 'reading' ? {} : returned;
  const shown = (given: readonly Held[] | undefined) =>
    given && status !== 'missing' ? gradeShown(work, rubricOf(page, work), given) : null;
  return {
    status: WORDS[status] ?? null,
    returned_at: has.returnedAt ?? null,
    updated_at: has.updatedAt ?? null,
    seen_at: has.seenAt ?? null,
    grade: shown(has.given),
    previous: has.returnedAt ? shown(has.before) : null,
  };
}
