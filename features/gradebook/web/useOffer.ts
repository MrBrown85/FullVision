import { useState } from 'react';
import type { ChangeId, ClassId } from '../../../data-api/ids.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { canUndo, lastChange, undoChange } from '../../../data-api/undo.ts';
import { useDoor } from '../../../data-api/useDoor.ts';

interface Offer {
  readonly id: ChangeId;
  /** "Score cleared for Mateo Cruz". */
  readonly words: string;
}

/** What was just done, for as long as it can be taken back. */
export function useOffer(classId: ClassId) {
  const [last, setLast] = useState<Offer | null>(null);
  // Undone with ⌘Z, or changed since: there is nothing left to take back.
  const isOver = useDoor(() => last !== null && !canUndo(last.id));
  /** Offers back the change just made. */
  const tell = (words: string) => {
    const id = lastChange(classId);
    setLast(id && { id, words });
  };
  const undo = (): Undone | null => {
    setLast(null);
    return last && undoChange(last.id);
  };
  return { offer: isOver ? null : last, tell, undo, drop: () => setLast(null) };
}
