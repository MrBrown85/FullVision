/* repeat-press.ts — the second press of a double click counts for nothing on a level, its − or +, or Complete and
   Incomplete: it would take off what the first put on (docs/decisions/2026-12-24-a-double-click-counts-once.md). Heard
   before the page's own handlers, so none of them sees it. Two quick taps some way apart, a level's and its −'s, are two
   presses, though the browser counts them as a double. The new app's is ui/isRepeatPress.ts. */
const ACTIONS = new Set([
  ...['graderLevel', 'graderSix', 'graderMod', 'graderTagLevel', 'graderTagMod', 'graderMark'],
  ...['selectRubricScore', 'selectSixScore', 'selectTagLevel', 'setScoreMod', 'setCompletion'],
]);
const NEAR = 10;
let last: { x: number; y: number } | null = null;

// A key or a scroll between two presses can bring another student's button to the same place, and the browser counts on.
for (const moved of ['keydown', 'wheel', 'touchmove'])
  window.addEventListener(moved, () => (last = null), { capture: true, passive: true });

function isOnce(target: EventTarget | null): boolean {
  // A box ticked inside a level's tile is its own.
  if (!(target instanceof Element) || target.closest('input, label')) return false;
  const button = target.closest<HTMLElement>('[data-action], [data-gr]');
  const { action, gr } = button?.dataset ?? {};
  return ACTIONS.has(action ?? '') || gr === 'level' || gr === 'mod';
}

window.addEventListener(
  'click',
  e => {
    if (!isOnce(e.target)) return;
    const was = last;
    last = e.detail > 0 ? { x: e.clientX, y: e.clientY } : null;
    if (e.detail < 2 || !was || Math.hypot(e.clientX - was.x, e.clientY - was.y) > NEAR) return;
    e.preventDefault();
    e.stopPropagation();
  },
  true,
);

export {};
