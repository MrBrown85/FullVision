import { useLayoutEffect } from 'react';

/** Enter in a box can ask a question, and the question has the focus before the key does its own work: the same Enter, or one
 * held down, would then press Yes. While this box is up, Enter and Space do nothing until one is pressed afresh. */
export function useOwnPress(): void {
  useLayoutEffect(() => {
    let isAfresh = false;
    const hold = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      if (event.type === 'keydown' && !event.repeat) isAfresh = true;
      if (!isAfresh) event.preventDefault();
    };
    const kinds = ['keydown', 'keypress'] as const;
    for (const kind of kinds) document.addEventListener(kind, hold, { capture: true });
    return () => {
      for (const kind of kinds) document.removeEventListener(kind, hold, { capture: true });
    };
  }, []);
}
