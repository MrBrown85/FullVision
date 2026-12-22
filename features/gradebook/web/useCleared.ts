import { useState } from 'react';
import type { RowCell } from '../../../data-api/typed.ts';
import { hasScore, undoCell } from '../../../data-api/typed.ts';
import { useDoor } from '../../../data-api/useDoor.ts';

interface Cleared {
  readonly cell: RowCell;
  readonly studentName: string;
}

/** The score just cleared, for as long as it can be taken back. */
export function useCleared() {
  const [last, setLast] = useState<Cleared | null>(null);
  // Undone with ⌘Z, or scored again: there is nothing left to take back.
  const isOver = useDoor(() => last !== null && hasScore(last.cell));
  /** Takes it back, and answers with where it was. */
  const undo = (): RowCell | null => {
    setLast(null);
    return last && undoCell(last.cell) ? last.cell : null;
  };
  return { cleared: isOver ? null : last, tell: setLast, undo };
}
