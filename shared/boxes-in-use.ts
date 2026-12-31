// Whether the teacher is typing in a box or holding a press, and what waits until they have finished. It listens from when
// it loads, so every page of the teacher's app asks for it at the start (data-api/layer.ts).

/** True while the teacher is typing in a field on the page. Drawing it again then replaces the field mid-entry: Chrome fires
    blur on the removed input, its handler saves the half-typed value ("1" of "16"), and the new input shows that value. */
export function isTyping(): boolean {
  const at = document.activeElement as HTMLElement | null;
  if (!at || at === document.body) return false;
  return at.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName);
}

/* A press on a button is what usually moves focus out of a field. A redraw between its pointerdown and the click swaps the
   button out from under the pointer and the click is lost. So a redraw that comes during a press waits for it to finish. */
let isDown = false;
export const isPressing = (): boolean => isDown;

document.addEventListener('pointerdown', () => void (isDown = true), true);
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => void (isDown = false), true);

function afterPress(fn: () => void): void {
  let done = false;
  const run = (): void => {
    if (done) return;
    done = true;
    document.removeEventListener('pointerup', run, true);
    document.removeEventListener('pointercancel', run, true);
    clearTimeout(guard);
    // The click is dispatched after pointerup in the same task.
    setTimeout(fn, 0);
  };
  document.addEventListener('pointerup', run, true);
  document.addEventListener('pointercancel', run, true);
  // A press that never reports its end (released outside the window).
  const guard = setTimeout(run, 2000);
}

/* Scrolling over a focused number box changes its value in Chrome, one step per scroll tick: a teacher who typed 6 and then
   moved a trackpad or Magic Mouse saw it run to 1 or 9, and that number was saved when she left the box. Leave the box
   instead, keeping the typed value, and let the page scroll. */
document.addEventListener(
  'wheel',
  e => {
    const el = e.target as HTMLInputElement | null;
    if (el && el.tagName === 'INPUT' && el.type === 'number' && el === document.activeElement) el.blur();
  },
  { passive: true, capture: true },
);

let isTypingWaited = false;
let isPressWaited = false;

/** Tells `hear` once nobody is typing or pressing. `each` is told each time this looks again. */
export function onceCalm(hear: () => void, each: () => void): void {
  each();
  const again = (): void => onceCalm(hear, each);
  if (isTyping()) {
    if (isTypingWaited) return;
    isTypingWaited = true;
    // Checked a tick later: Enter or Tab moves straight into the next one.
    const left = (): void =>
      void setTimeout(() => {
        isTypingWaited = false;
        again();
      }, 0);
    document.addEventListener('focusout', left, { once: true });
    return;
  }
  if (!isDown) return hear();
  if (isPressWaited) return;
  isPressWaited = true;
  afterPress(() => {
    isPressWaited = false;
    again();
  });
}
