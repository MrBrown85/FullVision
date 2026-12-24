import { useState } from 'react';
import { returnNow } from '../../../data-api/returnSoon.ts';
import { canUndo, undoChange } from '../../../data-api/undo.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { Told } from '../model/told.ts';

export type Tell = (told: Told | null) => void;

/** What was just done or refused on the page, until its time is up or its change no longer stands. A new message with an
    Undo sends a Return still waiting on its own. */
export function useTold() {
  const [last, setLast] = useState<{ readonly told: Told; readonly key: number } | null>(null);
  const isOver = useDoor(() => Boolean(last?.told.change && !canUndo(last.told.change)));
  const tell: Tell = told => {
    if (!told) return;
    if (told.change && !told.isReturn) returnNow();
    setLast(was => ({ told, key: (was?.key ?? 0) + 1 }));
  };
  const undo = () => {
    if (last?.told.change) undoChange(last.told.change);
    setLast(null);
  };
  return { last: isOver ? null : last, tell, undo, drop: () => setLast(null) };
}
