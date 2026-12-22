// The menu on a score: what it offers, and in what words.
import type { Status } from '../../../data-api/marks.ts';

export type CellAction = 'edit' | 'clear' | 'takeBack' | Status;

interface Line {
  readonly id: CellAction;
  readonly name: string;
  /** Why it can't be chosen. */
  readonly off?: string;
}

const STATUSES = [
  { id: 'missing', put: 'Mark Missing', take: 'Undo Missing' },
  { id: 'excused', put: 'Excuse', take: 'Undo Excuse' },
  { id: 'late', put: 'Mark Late', take: 'Undo Late' },
] as const;

/** What the cell has for the menu to act on. */
interface About {
  readonly status: Status | null;
  readonly hasScore: boolean;
  /** The student has been given the grade. */
  readonly isReturned: boolean;
}

/** Its lines, in the groups a thin line parts. */
export function cellMenu({ status, hasScore, isReturned }: About): readonly (readonly Line[])[] {
  const clear: Line = { id: 'clear', name: 'Clear Score', ...(!hasScore && { off: 'There is no score to clear.' }) };
  const statuses = STATUSES.map(({ id, put, take }): Line => ({ id, name: id === status ? take : put }));
  const back: Line[] = isReturned ? [{ id: 'takeBack', name: 'Take Back' }] : [];
  return [[{ id: 'edit' as const, name: 'Edit Score' }, clear], statuses, back].filter(group => group.length);
}

/** What is said while a grade can still be kept. */
export const takingBackWords = (firstName: string): string => `Taking back from ${firstName}`;
