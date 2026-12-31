// A read, for React, that leaves the page still while the teacher is busy in it: a change waits while they type in a box or
// hold the mouse down.
import { useSyncExternalStore } from 'react';
import { onChange } from './changes.ts';
import { isPressing, isTyping } from '../shared/boxes-in-use.ts';

/** The page, and not the student list beside it. */
const isBusy = (): boolean =>
  isPressing() || (isTyping() && document.activeElement?.closest('main') instanceof HTMLElement);

const waiting = new Set<() => void>();

function tellWaiting(): void {
  if (isBusy()) return;
  const those = [...waiting];
  waiting.clear();
  for (const listener of those) listener();
}

/** Once the press or the key has done what it does: Enter goes from one box to the next. */
const lookAgain = (): void => {
  if (waiting.size) setTimeout(tellWaiting);
};
for (const event of ['focusout', 'pointerup', 'pointercancel', 'keyup']) document.addEventListener(event, lookAgain);

function onCalm(listener: () => void): () => void {
  const stop = onChange(({ data }) => {
    if (data && isBusy()) waiting.add(listener);
    else listener();
  });
  return () => {
    stop();
    waiting.delete(listener);
  };
}

/** `useDoor` for a page with boxes to type in. */
export const useCalm = <T>(read: () => T): T => useSyncExternalStore(onCalm, read);
