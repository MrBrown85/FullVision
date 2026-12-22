import { useEffect, useEffectEvent } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { RowCell } from '../../../data-api/typed.ts';
import { undoTyped } from '../../../data-api/typed.ts';

/** ⌘Z, or Ctrl+Z, takes back the last score typed in this class. In a text box it is the box's own undo. */
export function useUndo(classId: ClassId, onUndone: (cell: RowCell) => void): void {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const isUndo = (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key === 'z';
    const isInText = event.target instanceof Element && event.target.closest('input, textarea, [contenteditable]');
    if (!isUndo || isInText) return;
    event.preventDefault();
    const cell = undoTyped(classId);
    if (cell) onUndone(cell);
  });
  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}
