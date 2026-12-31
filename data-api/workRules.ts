// Rules of a piece of work that ask nothing of the class: what a new one starts as, its factor, its dates, and what its
// print box is called.
import type { StudentId } from './ids.ts';
import type { Assessment } from './assessments.ts';
import type { WorkDates } from './workDates.ts';

/** Competencies is a level on each competency, with no rubric. It is stored as Rubric is, with none chosen. Dibels is a
    reading benchmark, which counts toward no grade. */
export type NewScoring = 'rubric' | 'points' | 'complete' | 'competencies' | 'dibels';

export type Way = 'individual' | 'pair' | 'group';

/** Who does it, and with whom. */
export interface WorkTogether {
  readonly way: Way;
  readonly leftOut: readonly StudentId[];
  /** Kept while another way is chosen, as `groups` is, until it is saved. */
  readonly pairs: readonly (readonly StudentId[])[];
  readonly groups: readonly (readonly StudentId[])[];
  readonly groupCount: number;
}

/** What `kind` starts as. */
export const FIRST_KIND = 'written';

export const ALONE: WorkTogether = { way: 'individual', leftOut: [], pairs: [], groups: [], groupCount: 4 };

/** Showing the factored score means something only for points that count other than once. */
export const mayShowFactored = ({
  scoring,
  factor,
}: {
  readonly scoring: NewScoring;
  readonly factor: number;
}): boolean => scoring === 'points' && factor !== 1;

/** What its own print box is called. '' for a reading benchmark, whose class sheet prints from Assignments. */
export function printName(scoring: Assessment['scoring']): string {
  if (scoring === 'dibels') return '';
  return scoring === 'levels' ? 'Print Rubrics' : 'Print Scores';
}

const MIN_FACTOR = 0.1;

const MAX_FACTOR = 10;

const factorNear = (value: number): number => Math.max(MIN_FACTOR, Math.min(MAX_FACTOR, Math.round(value * 10) / 10));

/** A typed Factor, to one decimal from 0.1 to 10. Null when it isn't a number over 0. */
export function factorTyped(text: string): number | null {
  const value = Number(text.trim() || NaN);
  return Number.isFinite(value) && value > 0 ? factorNear(value) : null;
}

/** One press of − or + from a Factor. */
export const factorStepped = (from: number, by: -1 | 1): number => factorNear(from + by * 0.5);

/** `day` moved by a number of days. */
export function dayMoved(day: string, by: number): string {
  const moved = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(moved.getTime())) return day;
  moved.setUTCDate(moved.getUTCDate() + by);
  return moved.toISOString().slice(0, 10);
}

/** A last day before the due date is none: the server makes it Yes, Marked Late. */
export const settled = (to: WorkDates): WorkDates =>
  to.late === 'until' && to.until && to.due && to.until < to.due ? { ...to, late: 'keep', until: '' } : to;
