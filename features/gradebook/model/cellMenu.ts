// The menu on a score: what it offers, and in what words.
import type { Status } from '../../../data-api/marks.ts';

export type CellAction = 'edit' | 'clear' | Status;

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

/** Its lines, in the groups a thin line parts. */
export function cellMenu(status: Status | null, hasScore: boolean): readonly (readonly Line[])[] {
  const clear = { id: 'clear', name: 'Clear Score' } as const;
  return [
    [{ id: 'edit', name: 'Edit Score' }, hasScore ? clear : { ...clear, off: 'There is no score to clear.' }],
    STATUSES.map(({ id, put, take }) => ({ id, name: id === status ? take : put })),
  ];
}
