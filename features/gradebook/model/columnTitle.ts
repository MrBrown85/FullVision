// The second line of a slanted title.
import type { Assessment } from '../../../data-api/assessments.ts';

const TOGETHER = { pair: 'Pair', group: 'Group' } as const;

/** "Oct 10 · Out of 45 · Pair". Needs a Category is told apart, for its own colour (needsCategory). */
export const titleLine = ({ assignedShort, scoring, outOf, together }: Assessment): string =>
  [assignedShort, scoring === 'points' && `Out of ${outOf || 100}`, together && TOGETHER[together]]
    .filter(Boolean)
    .join(' · ');
