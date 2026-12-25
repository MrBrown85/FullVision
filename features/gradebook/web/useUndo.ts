import { useEffect, useEffectEvent } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { redoLast, undoLast } from '../../../data-api/undo.ts';
import { undoKey } from '../../../ui/undoKey.ts';

/** Undo and Redo for this class's scores, by their keys. In a text box they are the box's own, and
    with a dialog open there is no seeing what they would change. */
export function useUndo(classId: ClassId, onUndone: (undone: Undone) => void): void {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const asked = undoKey(event);
    const isElsewhere =
      event.target instanceof Element && event.target.closest('input, textarea, [contenteditable], [role="dialog"]');
    if (!asked || isElsewhere) return;
    event.preventDefault();
    const undone = asked === 'undo' ? undoLast(classId) : redoLast(classId);
    if (undone) onUndone(undone);
  });
  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}
