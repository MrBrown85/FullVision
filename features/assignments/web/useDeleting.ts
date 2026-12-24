import { useEffect, useEffectEvent, useRef } from 'react';
import type { AssessmentId, ChangeId, ClassId } from '../../../data-api/ids.ts';
import { undoChange } from '../../../data-api/undo.ts';
import { undoKey } from '../../../ui/undoKey.ts';
import type { Ask } from '../../../ui/useQuestion.tsx';
import { askDelete, workDeleted } from '../model/deleting.ts';
import type { Tell } from './useTold.ts';

const TYPING = 'input, textarea, select, [contenteditable], [role=dialog], [role=alertdialog]';

/** Deleting work: it asks, then moves it to Recently Deleted. ⌘Z, or Ctrl and Z, puts back the last one until the page is
    left, unless the calendar has a change of its own to take back. Answers whether it was deleted. */
export function useDeleting(classId: ClassId, ask: Ask, tell: Tell) {
  const last = useRef<ChangeId>(null);
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (undoKey(event) !== 'undo' || !last.current || event.defaultPrevented) return;
    if (event.target instanceof Element && event.target.closest(TYPING)) return;
    event.preventDefault();
    undoChange(last.current);
    last.current = null;
  });
  useEffect(() => {
    const heard = (event: KeyboardEvent) => press(event);
    document.addEventListener('keydown', heard);
    return () => document.removeEventListener('keydown', heard);
  }, []);
  return async (id: AssessmentId): Promise<boolean> => {
    const question = askDelete(classId, id);
    if (!question || !(await ask(question))) return false;
    const told = workDeleted(classId, id);
    if (told?.change) last.current = told.change;
    tell(told);
    return told !== null;
  };
}
