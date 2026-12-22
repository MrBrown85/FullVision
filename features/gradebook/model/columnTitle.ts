// The second line of a slanted title.
import type { Assessment } from '../../../data-api/assessments.ts';

const TOGETHER = { pair: 'Pair', group: 'Group' } as const;

/** "Oct 10 · Out of 45 · Pair". Needs a Category is told apart, for its own colour (needsCategory). */
export const titleLine = ({ assignedShort, scoring, outOf, together }: Assessment): string =>
  [assignedShort, scoring === 'points' && `Out of ${outOf || 100}`, together && TOGETHER[together]]
    .filter(Boolean)
    .join(' · ');

/** After the second line, in its own colour: the work's grade counts nowhere until it has a category. */
export const NEEDS_CATEGORY = 'Needs a Category';
export const NEEDS_CATEGORY_TIP =
  'This class has categories, so this work needs one. Edit the assignment to choose one.';
