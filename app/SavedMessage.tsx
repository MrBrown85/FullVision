// What New Assessment has just saved, said on the page it goes back to, with Undo when it moved grades.
import { useSyncExternalStore } from 'react';
import type { ChangeId } from '../data-api/ids.ts';
import { undoChange } from '../data-api/undo.ts';
import { AfterSave } from '../features/new-assessment/web/AfterSave.tsx';
import { UndoMessage } from '../ui/UndoMessage.tsx';

interface Said {
  readonly words: string;
  readonly undo: ChangeId | null;
}

let said: Said | null = null;
const listeners = new Set<() => void>();

export function say(next: Said | null): void {
  said = next;
  for (const listener of listeners) listener();
}

function listen(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Over whichever page is open, with the windows for the teacher's other classes. */
export const SavedMessage = () => (
  <>
    <AfterSave />
    <Message />
  </>
);

function Message() {
  const now = useSyncExternalStore(listen, () => said);
  if (!now) return null;
  const { words, undo } = now;
  return (
    <UndoMessage
      key={words + undo}
      words={words}
      onUndo={
        undo
          ? () => {
              undoChange(undo);
              say(null);
            }
          : undefined
      }
      onGone={() => say(null)}
    />
  );
}
