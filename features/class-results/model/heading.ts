// The line under the title: what the work is, and what it counts for.
import type { Assessment } from '../../../data-api/assessments.ts';

interface About {
  readonly assessment: Assessment;
  /** '' with none. */
  readonly category: string;
  /** Its share of the course grade, in percent. */
  readonly share: number | null;
  /** A reading benchmark's latest window. */
  readonly window: string | null;
}

export const titleOf = ({ title }: Pick<Assessment, 'title'>): string => title || 'Assessment';

/** "Quizzes & Checks · Out of 10 · 4% of the course grade · Due Jun 28, 2026". Each only if it has one. */
export function subtitle({ assessment, category, share, window }: About): string {
  const { scoring, outOf } = assessment;
  const due = scoring === 'dibels' ? '' : assessment.dueShort || assessment.assignedShort;
  return [
    category,
    scoring === 'points' && `Out of ${outOf ?? 100}`,
    scoring === 'complete' && 'Complete/Incomplete',
    window && `${window} window`,
    share !== null && `${share}% of the course grade`,
    due && `Due ${due}`,
  ]
    .filter(Boolean)
    .join(' · ');
}
