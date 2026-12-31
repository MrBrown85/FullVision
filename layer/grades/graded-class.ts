// What the grade math is told of a class: its settings, its work and its competencies. Plain data, so a setting can be
// tried without being saved.
import type { AssessmentId, CategoryId, CompetencyId, CourseId, FolderId } from '../ids.ts';
import type { Scale } from './scale.ts';

export type Style = 'proficiency' | 'letter' | 'both';
type Method = 'average' | 'median' | 'mostRecent' | 'highest' | 'mode' | 'decayingAvg';

export interface GradedClass {
  readonly style: Style;
  readonly method: Method;
  /** Decaying Average: how much of the level the newest score is, 0 to 1. */
  readonly decay: number;
  /** Only a competency's last so many scores count. Null: all of them. */
  readonly recentLimit: number | null;
  /** From classes set up before categories: how work in a category weighs against work in none. */
  readonly typeWeights: { readonly summative: number; readonly formative: number };
  readonly foldersAsOne: boolean;
  readonly coursesEqual: boolean;
  /** The course % is shown as a whole number. */
  readonly isWholePercent: boolean;
  readonly scale: Scale;
  readonly terms: readonly { readonly number: number; readonly starts: string; readonly ends: string }[];
  /** The day it is where the class is. */
  readonly today: string;
  readonly categories: readonly Category[];
  readonly folders: readonly { readonly id: FolderId; readonly isOne: boolean }[];
  /** In the learning map's order. */
  readonly competencies: readonly Competency[];
  /** In the order they were made: of two on one day, the later made counts later. Drafts too, which count toward nothing. */
  readonly work: readonly Piece[];
}

export interface Category {
  readonly id: CategoryId;
  readonly weight: number;
  /** points: every point earned over every point possible. percent: each piece's own percent, averaged. */
  readonly counting: 'points' | 'percent';
}

interface Competency {
  readonly id: CompetencyId;
  readonly folder: FolderId | null;
  readonly course: CourseId | null;
}

export interface Row {
  /** What its marks are kept under. */
  readonly key: string;
  readonly weight: number;
  /** What each level is worth, from 1 to 4. */
  readonly points: readonly [number, number, number, number];
  readonly competencies: readonly CompetencyId[];
}

export interface Piece {
  readonly id: AssessmentId;
  /** '' with none: it is in every report. */
  readonly date: string;
  readonly isDraft: boolean;
  readonly scoring: 'levels' | 'points' | 'complete' | 'reading';
  /** What it is out of, less any question dropped for everyone. */
  readonly outOf: number;
  /** It counts this many times. */
  readonly factor: number;
  readonly category: CategoryId | null;
  /** Those it is about that the class still has. */
  readonly competencies: readonly CompetencyId[];
  /** Null: it has none, or one with no rows. */
  readonly rubric: {
    readonly rows: readonly Row[];
    /** Those the whole rubric gives one level, never one for each row. */
    readonly competencies: readonly CompetencyId[];
  } | null;
}

export const hasPoints = ({ scoring }: Piece): boolean => scoring === 'points' || scoring === 'complete';

/** Whether it counts toward any grade: work in a 0% category doesn't, and still shows as evidence. */
export const isCounted = ({ category }: Pick<Piece, 'category'>, { categories }: GradedClass): boolean =>
  !category || (categories.find(({ id }) => id === category)?.weight ?? 1) > 0;

/** What its marks are kept under now, in its own order. '' is one level for the whole of it. */
export const keysOf = ({ rubric, competencies }: Piece): readonly string[] =>
  rubric ? rubric.rows.map(({ key }) => key) : competencies.length ? competencies : [''];

/** The competencies a rubric scores, each once: its rows' in their order, then the whole rubric's. */
export const competenciesScored = <Id>({
  rows,
  competencies,
}: {
  readonly rows: readonly { readonly competencies: readonly Id[] }[];
  readonly competencies: readonly Id[];
}): readonly Id[] => [...new Set([...rows.flatMap(row => row.competencies), ...competencies])];
