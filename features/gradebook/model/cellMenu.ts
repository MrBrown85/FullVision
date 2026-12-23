// The menu on a score: what it offers, and in what words.
import type { Status } from '../../../data-api/marks.ts';

/** A line of the menu. The last three are a status (data-api/marks.ts), put on or taken off. */
export type CellAction = 'edit' | 'clear' | 'observe' | 'takeBack' | 'missing' | 'excused' | 'late';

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
  const more: Line[] = [{ id: 'observe', name: 'Add Observation' }];
  if (isReturned) more.push({ id: 'takeBack', name: 'Take Back' });
  return [[{ id: 'edit', name: 'Edit Score' }, clear], statuses, more];
}

/** What is said while a grade can still be kept. */
export const takingBackWords = (firstName: string): string => `Taking back from ${firstName}`;
