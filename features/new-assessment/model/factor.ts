// The Factor: how many times the work counts. What is typed, its − and +, and what it does.
import type { CategoryShare } from '../../../data-api/categoryShare.ts';
import type { AssessmentDraft } from './draft.ts';
import { pointsFrom } from './points.ts';

const LEAST = 0.1;
const MOST = 10;
const STEP = 0.5;

const held = (factor: number): number => Math.max(LEAST, Math.min(MOST, Math.round(factor * 10) / 10));

/** One typed, to one decimal and from 0.1 to 10. Null for anything that is not a number above 0. */
function factorFrom(text: string): number | null {
  const factor = Number(text);
  return factor > 0 && Number.isFinite(factor) ? held(factor) : null;
}

type Changed = Pick<AssessmentDraft, 'factor' | 'factorTyped'>;

/** While it is typed it counts at once. One saved some other way, 1.25 say, is kept exactly while the box still says it. */
export function factorTyped(text: string, draft: AssessmentDraft): Changed {
  if (text === String(draft.factor)) return { factor: draft.factor, factorTyped: text };
  return { factor: factorFrom(text) ?? draft.factor, factorTyped: text };
}

/** One press of − or +. */
export const factorStepped = ({ factor }: AssessmentDraft, by: -1 | 1): Changed => ({
  factor: held(factor + by * STEP),
  factorTyped: null,
});

const said = (points: number): string => String(Math.round(points * 100) / 100);

/** What students see instead of what the teacher enters. */
export function factoredHint({ points, factor }: AssessmentDraft): string {
  const max = pointsFrom(points);
  if (max === null) return 'Students see the score times the Factor. You still grade it as you set it.';
  return `Students see it out of ${said(max * factor)}. You still grade it out of ${said(max)}.`;
}

/** Beside the bar, or in its place when there is none to draw. '' for nothing to say. */
export function shareWords(share: CategoryShare): { readonly share: string; readonly of: string } {
  if (share.kind === 'uncategorized') return { share: '', of: 'Not in the course %' };
  if (share.kind === 'zero') return { share: '', of: `${share.category || 'Its category'} counts 0%` };
  if (share.kind === 'none') return { share: '', of: '' };
  return { share: `${share.words} of`, of: share.category || 'the course %' };
}
