// Add Work for the Class is a page of its own, and closing it is Back. The page before is drawn again, so the keyboard goes
// back to what opened Add Work by what that was called.
import type { AnyRouter } from '@tanstack/react-router';
import { ADD_WORK_PAGE } from './pages.ts';

interface Opener {
  readonly path: string;
  readonly find: () => HTMLElement | undefined;
}

let opener: Opener | null = null;

const nameOf = (own: Element): string => own.getAttribute('aria-label') ?? own.textContent.trim();

function openerNow(path: string): Opener | null {
  const own = document.activeElement;
  if (!own || own === document.body || !nameOf(own)) return null;
  const name = nameOf(own);
  const alike = () => [...document.querySelectorAll<HTMLElement>(own.localName)].filter(each => nameOf(each) === name);
  const at = alike().findIndex(each => each === own);
  return { path, find: () => alike()[at] };
}

const LONGEST_WAIT_MS = 5000;

/** Once it is drawn, unless the teacher has gone on by then. */
function focusWhenDrawn({ find }: Opener): void {
  const late = performance.now() + LONGEST_WAIT_MS;
  const stop = new AbortController();
  const goneOn = () => stop.abort();
  for (const press of ['keydown', 'pointerdown'])
    addEventListener(press, goneOn, { capture: true, signal: stop.signal });
  let seen: HTMLElement | undefined;
  const look = () => {
    if (stop.signal.aborted) return;
    const now = find();
    // A box over the page takes the keyboard as it opens, a moment after it is drawn.
    if (now && now === seen) now.focus({ preventScroll: true });
    if ((now && now === document.activeElement) || performance.now() > late) return stop.abort();
    seen = now;
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

export function watchOpener(router: AnyRouter): void {
  router.subscribe('onBeforeNavigate', ({ fromLocation, toLocation, pathChanged }) => {
    if (pathChanged && toLocation.pathname === ADD_WORK_PAGE) opener = openerNow(fromLocation?.pathname ?? '');
  });
  router.subscribe('onRendered', ({ fromLocation, toLocation, pathChanged }) => {
    if (!pathChanged || fromLocation?.pathname !== ADD_WORK_PAGE) return;
    if (opener?.path === toLocation.pathname) focusWhenDrawn(opener);
    opener = null;
  });
}
