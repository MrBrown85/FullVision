// While the sign-in is checked the page's main part is inert, so a click there does nothing. A key goes to the page as a
// whole instead, where many of its parts listen: it is stopped here, before any of them hears it. The top bar, the student
// list and Help still have theirs. A file let go there, or something pasted, is stopped the same way.
import { isArriving, isLocked } from '../data-api/open.ts';

const isNowhere = (target: EventTarget | null): boolean =>
  target === document || target === document.body || target === document.documentElement;

function stop(event: Event): void {
  if (!isLocked() || isArriving() || !isNowhere(event.target)) return;
  event.stopImmediatePropagation();
  if (event.type === 'drop') event.preventDefault(); // or the browser opens the file in the page's place
}

/** Call it before any page is loaded: of those that listen on the window, the first is heard first. */
export function stopKeysWhileLocked(): void {
  for (const kind of ['keydown', 'keyup', 'paste', 'drop']) window.addEventListener(kind, stop, { capture: true });
}
