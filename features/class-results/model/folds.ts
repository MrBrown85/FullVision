// Students' names that stay folded away until they are asked for: who has no comment, and who is done.
import type { Completion, Feedback } from '../../../data-api/results.ts';
import type { Student } from '../../../data-api/students.ts';
import { LABELS } from './labels.ts';
import type { Named } from './lists.ts';
import { withoutName } from './words.ts';

/** "2 of 25" have a comment, and how much of the whole that is, in percent. Null when nobody has a score. */
export function feedbackShare({
  written,
  without,
}: Feedback): { readonly count: string; readonly fill: number } | null {
  const total = written + without.length;
  return total ? { count: `${written} of ${total}`, fill: (written / total) * 100 } : null;
}

/** For the Mac: a heading, and the button that shows the names under it. */
export interface NamesFolded {
  readonly title: string;
  readonly count: string;
  /** A bar under the heading, in percent. Null for none. */
  readonly fill: number | null;
  readonly show: string;
  readonly hide: string;
  readonly students: readonly Student[];
}

export function feedbackFold(feedback: Feedback, named: Named): NamesFolded | null {
  const share = feedbackShare(feedback);
  const count = feedback.without.length;
  return (
    share && {
      title: LABELS.feedback,
      ...share,
      show: withoutName(count, false),
      hide: withoutName(count, true),
      students: feedback.without.flatMap(id => named.get(id) ?? []),
    }
  );
}

export function completeFold({ complete }: Completion, named: Named): NamesFolded | null {
  if (!complete.length) return null;
  const students = complete.flatMap(id => named.get(id) ?? []);
  return {
    title: LABELS.complete,
    count: `${students.length}`,
    fill: null,
    show: LABELS.showNames,
    hide: LABELS.hideNames,
    students,
  };
}
