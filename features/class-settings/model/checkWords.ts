// What Check With a Student says beside the settings.
import type { CheckedStudent } from '../../../data-api/checkStudent.ts';

const SHOWN = 6;

/** "Scores 2, 3, 4", "8 scores: …, 2, 3, 4" or, with a limit, "Last 3 of 5 scores: 2, 3, 4". */
export function scoresSaid(scores: readonly string[], limit: number | null): string {
  if (!scores.length) return 'No scores yet';
  if (limit && scores.length > limit)
    return `Last ${limit} of ${scores.length} scores: ${scores.slice(-limit).join(', ')}`;
  return scores.length > SHOWN
    ? `${scores.length} scores: …, ${scores.slice(-SHOWN).join(', ')}`
    : `Scores ${scores.join(', ')}`;
}

export const overallSaid = ({ overall }: Pick<CheckedStudent, 'overall'>): string => overall || 'No scores yet';

/** The first six, then how many more. */
export function firstOf<T>(changes: readonly T[]): { readonly shown: readonly T[]; readonly more: string } {
  const more = changes.length - SHOWN;
  return { shown: changes.slice(0, SHOWN), more: more > 0 ? `and ${more} more` : '' };
}

/** Under the ruler while it is edited: "Rowan Fairweather A 86%, was B 78.9% · 4 letter grades change". '' when nothing moves. */
export function effectSaid(check: {
  readonly name: string;
  readonly checked: Pick<CheckedStudent, 'overall'>;
  readonly was: string;
  readonly changes: readonly unknown[];
}): string {
  const { name, checked, was, changes } = check;
  const count = changes.length;
  return [
    was && `${name} ${overallSaid(checked)}, ${was.replace('Was', 'was')}`,
    count && `${count} letter ${count === 1 ? 'grade changes' : 'grades change'}`,
  ]
    .filter(Boolean)
    .join(' · ');
}
