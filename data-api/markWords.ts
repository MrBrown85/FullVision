// What is said of a mark that wasn't saved, and which status a stored code is.
import type { Saved, Status } from './marks.ts';

/** What to say when a mark wasn't saved. A device with no room left shows on the sync dot alone. */
export function refusedWords(answer: Saved): string {
  if (answer.saved || answer.why === 'no room') return '';
  if (answer.why === 'not allowed') return 'Not saved. You can look at this class, but not change it.';
  if (answer.why === 'locked') return 'Not saved. Take off Missing or Excused to change this score.';
  return 'Not saved.';
}

export const STATUS_CODES = { missing: 'NS', excused: 'EXC', late: 'LATE' } as const;

const STATUSES = ['missing', 'excused', 'late'] as const;

export const statusFrom = (code: unknown): Status | null =>
  STATUSES.find(status => STATUS_CODES[status] === code) ?? null;
