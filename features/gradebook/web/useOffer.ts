import { useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { canUndo, lastChange, undoChange } from '../../../data-api/undo.ts';
import { useDoor } from '../../../data-api/useDoor.ts';

interface Offer {
  readonly key: string;
  /** "Score cleared for Mateo Cruz". */
  readonly words: string;
  /** Null when there is nothing to take back: a list was copied. */
  readonly undo: (() => Undone | null | void) | null;
  /** Undone another way, or changed since: there is nothing left to take back. */
  readonly isOver: () => boolean;
}

/** What was just done, for as long as it can be taken back. */
export function useOffer(classId: ClassId) {
  const [last, show] = useState<Offer | null>(null);
  const isOver = useDoor(() => last !== null && last.isOver());
  /** Offers back the change just made. */
  const tell = (words: string) => {
    const id = lastChange(classId);
    show(id && { key: id, words, undo: () => undoChange(id), isOver: () => !canUndo(id) });
  };
  /** Says what was done, with no Undo. */
  const say = (words: string) => show({ key: words, words, undo: null, isOver: () => false });
  const undo = (): Undone | null => {
    show(null);
    return last?.undo?.() ?? null;
  };
  return { offer: isOver ? null : last, show, tell, say, undo, drop: () => show(null) };
}
