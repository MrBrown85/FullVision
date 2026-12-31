// @ts-check
/* motion-pill.js — the lit pill in the bar along the bottom glides to the new tab, in step with the page (Colin,
   Dec 5 2026, after Reddit's bar: "Yes, try the glide"). Moved from s/motion.js, which calls it around each
   draw: before() as a tab turns, glide() after. A tap or a swipe both turn the tab, so it is played here and
   not by shared/seg-glide.js's watcher, which leaves this bar alone. With Reduce Motion the lit tab just
   changes (SegGlide.run plays nothing then). It loads before motion.js. */
export const StudentMotionPill = (function () {
  'use strict';

  /** The lit pill before a tab's draw, from the bar's left edge.*/
  let pill: { x: number; width: number } | null = null;

  function pillNow(
    root: HTMLElement | null,
  ): { bar: HTMLElement; on: HTMLElement; x: number; width: number; box: DOMRect; r: DOMRect } | null {
    const bar = (root && root.querySelector('.sp-tabs-bottom')) as HTMLElement | null;
    const on = (bar && bar.offsetParent !== null ? bar.querySelector('.sp-tab-on') : null) as HTMLElement | null;
    if (!bar || !on) return null;
    const box = bar.getBoundingClientRect();
    const r = on.getBoundingClientRect();
    return { bar: bar, on: on, x: r.left - box.left, width: r.width, box: box, r: r };
  }

  /**
   * Before the draw.
   **/
  function before(root: HTMLElement | null, isTab: boolean) {
    pill = isTab ? pillNow(root) : null;
  }

  /**
   * After the draw.
   **/
  function glide(root: HTMLElement | null, ms: number) {
    const was = pill;
    pill = null;
    const now = was && window.SegGlide ? pillNow(root) : null;
    if (!was || !now || Math.abs(now.x - was.x) < 1) return;
    window.SegGlide.run(now.bar, { left: now.box.left + was.x, width: was.width }, now.r, ms);
  }

  return { before: before, glide: glide };
})();

window.StudentMotionPill = StudentMotionPill; // bridge until the classic files that read it import it
