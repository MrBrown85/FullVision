// Closing the browser tab, or reloading it, while something typed isn't saved. The browser asks, in its own words.

const waiting = new Set<string>();
let isAgreed = false;

function ask(event: BeforeUnloadEvent): void {
  if (waiting.size && !isAgreed) event.preventDefault();
}

/** Asks before the tab closes, for as long as `isKept`. `about` names what was typed. */
export function askBeforeClosing(about: string, isKept: boolean): void {
  isAgreed = false;
  if (isKept) waiting.add(about);
  else waiting.delete(about);
  // Only while there is something to lose: a page that listens is slower to come back to.
  if (waiting.size) addEventListener('beforeunload', ask);
  else removeEventListener('beforeunload', ask);
}

/** The teacher has already said in FullVision that it may be lost, so the browser doesn't ask again. */
export const agreeToClose = (isYes: boolean): void => void (isAgreed = isYes);
