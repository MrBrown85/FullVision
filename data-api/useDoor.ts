// A read, for React: the screen draws again when its answer changes, and only then. The reads give the same object back
// for as long as the answer says the same thing (changes.ts, kept), which is what lets React compare them.
import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { onChange } from './changes.ts';
import { noteWriting } from './heldDraft.ts';
import { keepUnsaved } from './saving.ts';

/** `useDoor(() => readStudents(classId, 'lastName'))`. */
export const useDoor = <T>(read: () => T): T => useSyncExternalStore(onChange, read);

/** Milliseconds after the last change. Long enough for the score just typed to show, and the next to be typed. */
const REST = 150;
const listeners = new Set<() => void>();
let rests = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

onChange(({ data }) => {
  if (!data) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    rests += 1;
    for (const listener of listeners) listener();
  }, REST);
});

function onRest(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Goes up a moment after the changes stop. A count over a whole class is worked out again then, in a `useMemo` that
 * names this, so typing a score never waits for it. */
export const useRest = (): number => useSyncExternalStore(onRest, () => rests);

/** `keepUnsaved` for what is typed in a form, while the form is on screen. */
export function useUnsaved(about: string, isKept: boolean): void {
  // As it is drawn, not a moment later: a quick press on a slow computer is answered by what is on screen.
  useLayoutEffect(() => {
    keepUnsaved(about, isKept);
    return () => keepUnsaved(about, false);
  }, [about, isKept]);
}

/** `noteWriting` for the words in a box, while the box is on screen. */
export function useWritingKept(about: string, text: string): void {
  useEffect(() => noteWriting(about, text), [about, text]);
  useEffect(() => () => noteWriting(about, null), [about]);
}
