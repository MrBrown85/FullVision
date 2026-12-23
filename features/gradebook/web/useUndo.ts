import { useEffect, useEffectEvent } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { redoLast, undoLast } from '../../../data-api/undo.ts';

/** ⌘Z or Ctrl+Z takes back, and with Shift, or Ctrl+Y, does again. */
function asked({ metaKey, ctrlKey, shiftKey, altKey, key }: KeyboardEvent): typeof undoLast | null {
  if (!(metaKey || ctrlKey) || altKey) return null;
  const letter = key.toLowerCase();
  if (letter === 'z') return shiftKey ? redoLast : undoLast;
  return letter === 'y' && !metaKey && !shiftKey ? redoLast : null;
}

/** Undo and Redo for this class's scores, by their keys. In a text box they are the box's own, and
    with a dialog open there is no seeing what they would change. */
export function useUndo(classId: ClassId, onUndone: (undone: Undone) => void): void {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const act = asked(event);
    const isElsewhere =
      event.target instanceof Element && event.target.closest('input, textarea, [contenteditable], [role="dialog"]');
    if (!act || isElsewhere) return;
    event.preventDefault();
    const undone = act(classId);
    if (undone) onUndone(undone);
  });
  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}
