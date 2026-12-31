// A returned copy of a mark as a student's page reads a grade, with only what the work is marked by now
// (database/functions/student-grade.sql): a row since taken off its rubric, or a competency off the class, is left out.
import type { Held, Json } from '../change.ts';
import { scoreIn } from '../grades/marked.ts';
import type { Rubrics } from '../rubrics.ts';
import { amount, text, whole } from '../reads.ts';
import type { Listed, PageOf } from './listed.ts';

export type Rubric = NonNullable<ReturnType<Rubrics['read']>>;
type Reply = Readonly<Record<string, Json>>;

/** The rubric the work is marked on, or null. One with no rows is none, as the grades have it (../grades/set-up.ts). */
export function rubricOf({ parts, classId }: PageOf, { rubric: id, scoring }: Listed): Rubric | null {
  const rubric = id && scoring === 'levels' ? parts.rubrics.read(classId, id) : null;
  return rubric?.rows.length ? rubric : null;
}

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
  if (scoring === 'points' || scoring === 'complete') return scoreIn({ scoring }, given).score;
  return isOnRows ? null : amount(wholeLevel(given)?.level);
}
const isOnRow = ({ criterion, competency }: Held): boolean => Boolean(criterion ?? competency);
const wholeLevel = (given: readonly Held[]) => whole(given.find(each => each.part === 'level' && !isOnRow(each))?.put);

const tagsShown = ({ competencies }: Listed, given: readonly Held[]): Reply =>
  entriesOf(
    competencies.map(id => {
      const own = given.filter(({ competency }) => competency === id);
      return [id, entryOf(own, false)] as const;
    }),
  );
/** Kept under the row each was first copied from. */
const rowsShown = (rubric: Rubric | null, given: readonly Held[]): Reply =>
  entriesOf(
    (rubric?.rows ?? []).map(({ id, origin }) => {
      const own = given.filter(({ criterion }) => criterion === origin);
      return [id, entryOf(own, true)] as const;
    }),
  );

/** Null: nothing to show. */
export function gradeShown(work: Listed, rubric: Rubric | null, given: readonly Held[]): Reply | null {
  const isByCompetency = !rubric && work.scoring === 'levels';
  const [byTag, byRow] = [isByCompetency ? tagsShown(work, given) : {}, rowsShown(rubric, given)];
  const ticked = given.flatMap(({ part, checkbox }) => (part === 'tick' && checkbox ? [checkbox] : []));
  const boxes = (rubric?.rows ?? []).flatMap(row => row.boxes).filter(({ origin }) => ticked.includes(origin));
  const checks = boxes.map(({ id }) => text(id)).sort();
  const comment = putIn(given, 'comment') ?? null;
  // One level for the whole work counts only while it is about no competency (keysOf, ../grades/graded-class.ts), and no row
  // or competency from before has a level.
  const isAboutSome = isByCompetency && work.competencies.length > 0;
  const isOnRows = !isByCompetency || isAboutSome || given.some(each => each.part === 'level' && isOnRow(each));
  const value = valueOf(work, given, isOnRows);
  // Left out because the work is about a competency now: sent as no grade yet, so what came back beside it still shows.
  const isLeftOut = isAboutSome && wholeLevel(given) !== null;
  const isBare = value === null && comment === null && !checks.length && !isLeftOut;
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

/** Two things a returned grade counts by, for My Learning: the day work with no date was first graded, and their own total
    on work marked Missing since. Nothing of a grade not returned: not even that there is one. */
export function countsBy(page: PageOf, work: Listed): Reply {
  const { parts, returned, firstDay } = page.mark(work.id);
  const given = (returned.returnedAt && work.scoring !== 'reading' && returned.given) || [];
  if (parts['status/']?.put === 'missing') {
    const outOf = work.scoring === 'points' ? scoreIn(work, given).ownOutOf : null;
    return outOf === null ? {} : { missing_out_of: outOf };
  }
  const isGraded = given.some(({ part }) => part === 'score' || part === 'level');
  return isGraded && !work.assigned && firstDay ? { first_graded_on: firstDay } : {};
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
