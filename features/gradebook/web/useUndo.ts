import { useEffect, useEffectEvent } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { undoLast } from '../../../data-api/undo.ts';

/** ⌘Z, or Ctrl+Z, takes back the last change to this class's scores. In a text box it is the box's own undo. */
export function useUndo(classId: ClassId, onUndone: (undone: Undone) => void): void {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const isUndo = (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key === 'z';
    const isInText = event.target instanceof Element && event.target.closest('input, textarea, [contenteditable]');
    if (!isUndo || isInText) return;
    event.preventDefault();
    const undone = undoLast(classId);
    if (undone) onUndone(undone);
  });
  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}
