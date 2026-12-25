import { useEffectEvent, useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useRest } from '../../../data-api/useDoor.ts';

/** What is on screen, which becomes `now` before the next paint, or as soon after as nothing `isBusy`. */
export function useWhenFree<T extends object | string | number>(now: T, isBusy: (shown: T) => boolean): T {
  const [shown, setShown] = useState(now);
  const look = useEffectEvent(() => {
    if (!isBusy(shown)) flushSync(() => setShown(now));
  });
  useLayoutEffect(() => {
    if (shown === now) return undefined;
    // After the click a press ends in, and once the next box has the keyboard.
    const soon = () => setTimeout(look, 0);
    queueMicrotask(look);
    const timer = setInterval(look, 2000);
    for (const name of ENDS) document.addEventListener(name, soon, true);
    return () => {
      clearInterval(timer);
      for (const name of ENDS) document.removeEventListener(name, soon, true);
    };
  }, [shown, now]);
  return shown;
}

const ENDS = ['pointerup', 'pointercancel', 'focusout'] as const;

let pressedAt = 0;
document.addEventListener('pointerdown', () => (pressedAt = Date.now()), true);
for (const name of ['pointerup', 'pointercancel']) document.addEventListener(name, () => (pressedAt = 0), true);

/** A box is being typed in, or the mouse is held down: what the page shows must not move. A press let go outside the
 * window is over after two seconds. */
const isInHand = (): boolean =>
  Date.now() - pressedAt < 2000 ||
  (document.activeElement instanceof HTMLElement &&
    (document.activeElement.isContentEditable || document.activeElement.matches('input, textarea, select')));

/** `useRest`, that waits while the teacher types or presses. */
export const useCalmRest = (): number => useWhenFree(useRest(), isInHand);
