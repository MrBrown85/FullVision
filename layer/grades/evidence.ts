// A competency's level from its evidence, by the way the class works one out.
import type { CompetencyId } from '../ids.ts';
import { hasPoints } from './graded-class.ts';
import type { GradedClass, Piece } from './graded-class.ts';
import { given } from './marked.ts';
import type { Given, Marked } from './marked.ts';
import { clamp, median, sum } from './numbers.ts';
import { isOut, outOfFor, rubricLevel } from './piece.ts';
import { levelOfPoints } from './scale.ts';
import type { Scale } from './scale.ts';

/** One level that says something of a competency. */
export interface Evidence extends Given {
  readonly piece: Piece;
  readonly day: string;
  /** The rubric's row it is from. Null: it isn't from one. */
  readonly row: string | null;
}

/** The levels a mark gives a competency, in the piece's own order. Missing and Excused work gives none. */
export function levelsFor(
  piece: Piece,
  marked: Marked,
  competency: CompetencyId,
  scale: Scale,
): readonly (Given & { readonly row: string | null })[] {
  if (isOut(marked)) return [];
  const { rubric, competencies } = piece;
  if (rubric) {
    if (rubric.competencies.includes(competency)) {
      const average = rubricLevel(rubric.rows, marked);
      return average === null ? [] : [{ ...given(levelOfPoints(average, 4, scale), 0), row: null }];
    }
    const rows = rubric.rows.filter(row => row.competencies.includes(competency));
    return rows.flatMap(({ key }) => {
      const level = marked.levels.get(key);
      return level ? [{ ...level, row: key }] : [];
    });
  }
  if (!competencies.includes(competency)) return [];
  const level = hasPoints(piece)
    ? marked.score !== null && given(levelOfPoints(marked.score, outOfFor(piece, marked), scale), 0)
    : marked.levels.get(competency);
  return level && level.level > 0 ? [{ ...level, row: null }] : [];
}

/** A level, and how many times it counts. */
interface Counted extends Pick<Given, 'level' | 'value'> {
  readonly times: number;
}

/** Counted by whole level, so 3+ and 3 are both 3. Of levels as common, the most recent, with its + or −. */
function mostCommon(levels: readonly Counted[]): number {
  const times = (level: number): number => sum(levels.filter(each => each.level === level).map(each => each.times));
  const most = Math.max(...levels.map(({ level }) => times(level)));
  return [...levels].reverse().find(({ level }) => times(level) === most)?.value ?? 0;
}

/** Each newer score moves the level. `times` goes along, so an older score still counts its Factor beside a newer one. */
function decaying([first, ...later]: readonly Counted[], decay: number): number {
  if (!first) return 0;
  const newer = clamp(decay, 0.01, 1);
  return later.reduce(
    (before, { value, times }) => {
      const [kept, share] = [(1 - newer) * before.times, newer * times];
      return { value: (before.value * kept + value * share) / (kept + share), times: kept + share };
    },
    { value: first.value, times: first.times },
  ).value;
}

type Ways = Pick<GradedClass, 'method' | 'decay' | 'recentLimit' | 'typeWeights'>;

/** Of levels the oldest first. 0: there are none. */
function worked(levels: readonly Counted[], { method, decay }: Pick<Ways, 'method' | 'decay'>): number {
  const values = levels.map(({ value }) => value);
  switch (method) {
    case 'mostRecent':
      return values.at(-1) ?? 0;
    case 'highest':
      return Math.max(0, ...values);
    case 'median':
      return median(values) ?? 0;
    case 'mode':
      return mostCommon(levels);
    case 'decayingAvg':
      return decaying(levels, decay);
    case 'average': {
      const times = sum(levels.map(each => each.times));
      return times > 0 ? sum(levels.map(each => each.value * each.times)) / times : 0;
    }
  }
}

const latest = <T>(all: readonly T[], { method, recentLimit }: Pick<Ways, 'method' | 'recentLimit'>): readonly T[] =>
  recentLimit && method !== 'mostRecent' ? all.slice(-recentLimit) : all;

/** Work in no category counts only for a competency with none in one, unless the class weighs the two. Left out, it takes
    none of the most recent's places. */
export function levelFrom(evidence: readonly Evidence[], ways: Ways): number {
  const { summative, formative } = ways.typeWeights;
  const inCategory = evidence.filter(({ piece }) => piece.category !== null);
  const counted = formative > 0 || !inCategory.length ? evidence : inCategory;
  const levels = latest(counted, ways).map(({ level, value, piece: { factor, category } }) => ({
    level,
    value,
    times: factor,
    isInOne: category !== null,
  }));
  const [inOne, inNone] = [true, false].map(isIn =>
    worked(
      levels.filter(({ isInOne }) => isInOne === isIn),
      ways,
    ),
  );
  if (!(formative > 0) || !inOne || !inNone) return inOne || inNone || 0;
  return Math.min(4, (inOne * summative + inNone * formative) / (summative + formative));
}

/** What a way of working a level out makes of these scores, the oldest first. */
export const exampleOf = (values: readonly number[], ways: Omit<Ways, 'typeWeights'>): number =>
  worked(
    latest(values, ways).map(value => ({ value, level: Math.round(value), times: 1 })),
    ways,
  );
