// A read, for React, that leaves the page still while the teacher is busy in it: a change from another device or tab waits
// while they type in a box or hold the mouse down, as on today's page (shared/data.ts, _invalidateAndRerender). What they
// change here shows at once.
import { useSyncExternalStore } from 'react';
import { onChange } from './changes.ts';
import { fieldsOf, numberOf } from './check.ts';
import { openClassId } from './open.ts';
import './layer.ts';
import { _localWrites } from '../shared/data-state.ts';
import { _isEditingField, _pointerPressed } from '../shared/data.ts';

/** The page, and not the student list beside it. */
const isBusy = (): boolean =>
  _pointerPressed || (_isEditingField() && document.activeElement?.closest('main') instanceof HTMLElement);

/** The moment of the last change made on this device. */
const ownChangeAt = (): number => numberOf(fieldsOf(fieldsOf(_localWrites)[openClassId() ?? ''])['at']) ?? 0;

let lastOwn = 0;
let isOwn = false;
// It hears first: every screen is added after it.
onChange(() => {
  isOwn = ownChangeAt() !== lastOwn;
  lastOwn = ownChangeAt();
});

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
    if (data && !isOwn && isBusy()) waiting.add(listener);
    else listener();
  });
  return () => {
    stop();
    waiting.delete(listener);
  };
}

/** `useDoor` for a page with boxes to type in. */
export const useCalm = <T>(read: () => T): T => useSyncExternalStore(onCalm, read);
