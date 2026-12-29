// The menu on a score: what it offers, and in what words.
import type { Status } from '../../../data-api/marks.ts';

/** A line of the menu. The last three are a status (data-api/marks.ts), put on or taken off. */
export type CellAction = 'edit' | 'clear' | 'observe' | 'takeBack' | 'missing' | 'excused' | 'late';

export interface CellMenuLine {
  readonly id: CellAction;
  readonly name: string;
  /** Why it can't be chosen. '' when it can. */
  readonly off: string;
}

const STATUSES = [
  { id: 'missing', put: 'Mark Missing', take: 'Undo Missing' },
  { id: 'excused', put: 'Excuse', take: 'Undo Excuse' },
  { id: 'late', put: 'Mark Late', take: 'Undo Late' },
] as const;

const NOT_GIVEN = 'This student wasn’t given this work.';

/** What the cell has for the menu to act on. */
interface About {
  readonly status: Status | null;
  readonly hasScore: boolean;
  /** The student has been given the grade. */
  readonly isReturned: boolean;
  /** Choose Students left them out of the work. */
  readonly isLeftOut: boolean;
}

/** Its lines, in the groups a thin line parts. */
export function cellMenu({ status, hasScore, isReturned, isLeftOut }: About): readonly (readonly CellMenuLine[])[] {
  const line = (id: CellAction, name: string, off = ''): CellMenuLine => ({ id, name, off });
  return [
    [line('edit', 'Edit Score'), line('clear', 'Clear Score', hasScore ? '' : 'There is no score to clear.')],
    STATUSES.map(({ id, put, take }) =>
      id === status ? line(id, take) : line(id, put, id === 'missing' && isLeftOut ? NOT_GIVEN : ''),
    ),
    [line('observe', 'Add Observation'), ...(isReturned ? [line('takeBack', 'Take Back')] : [])],
  ];
}

/** What is said while a grade can still be kept. */
export const takingBackWords = (firstName: string): string => `Taking back from ${firstName}`;
