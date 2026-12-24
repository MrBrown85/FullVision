import { useEffect, useEffectEvent, useState } from 'react';
import { returnNow } from '../../../data-api/returnSoon.ts';
import { canUndo, undoChange } from '../../../data-api/undo.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { undoKey } from '../../../ui/undoKey.ts';
import type { Told } from '../model/told.ts';

/** Where ⌘Z is the box's own, or nothing behind it can be seen. */
export const NOT_THE_PAGE = 'input, textarea, select, [contenteditable], [role=dialog], [role=alertdialog]';

export type Tell = (told: Told | null) => void;

/** What was just done or refused on the page, until its time is up or its change no longer stands. While it is up, ⌘Z, or
    Ctrl and Z, does what its Undo does. A new message with an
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
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (undoKey(event) !== 'undo' || event.defaultPrevented || isOver || !last?.told.change) return;
    if (event.target instanceof Element && event.target.closest(NOT_THE_PAGE)) return;
    event.preventDefault();
    undo();
  });
  useEffect(() => {
    const heard = (event: KeyboardEvent) => press(event);
    document.addEventListener('keydown', heard);
    return () => document.removeEventListener('keydown', heard);
  }, []);
  return {
    last: isOver ? null : last,
    tell,
    undo,
    undoLast: !isOver && last?.told.change ? undo : null,
    drop: () => setLast(null),
  };
}
