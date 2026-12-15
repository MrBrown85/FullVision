// @ts-check
/* grade-reader-bar.js — the white bar of Full Screen on the phone grader
   (teacher-mobile/grade-reader.js), as it lies over the paper.

   The paper runs to the bottom of the screen, under the bar (Colin, Dec 6
   2026: "make the black square that the rubric sits over top of transparent,
   so that the entire screen is actually usable"). The bar's height is kept in
   --m-reader-bar-h, so the paper's last lines can still scroll up above it
   and the page count sits just over it (grade.css).

   A sideways swipe on the bar goes to the next criterion or back one, as the
   dots do (Colin, Dec 6: "if i swipe the rubric card it should go to the next
   criterion"). It stops at the first and the last. The criterion slides in
   from the side it came from (Reduce Motion: no slide), and the tap a swipe
   ends on scores nothing. */
export const MGradeReaderBar = (function () {
  'use strict';

  const SWIPE = 40; // points sideways that make a swipe

  /** @param {HTMLElement} root @param {HTMLElement} bar */
  function keepRoom(root, bar) {
    const set = function () {
      root.style.setProperty('--m-reader-bar-h', (bar.hidden ? 0 : bar.offsetHeight) + 'px');
    };
    set();
    if (window.ResizeObserver) new ResizeObserver(set).observe(bar);
  }

  /** The criterion now on the bar comes in from the side it was swiped from. @param {HTMLElement} bar @param {number} dir */
  function slideIn(bar, dir) {
    const group = bar.querySelector('.m-score-group');
    const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!group || calm || typeof group.animate !== 'function') return;
    group.animate(
      [
        { transform: 'translateX(' + dir * 48 + 'px)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      {
        duration: 200,
        easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
      },
    );
  }

  /**
   * @param {HTMLElement} root Full Screen
   * @param {(dir: number) => boolean} step moves to the next (1) or the one before (-1); false at either end
   */
  function wire(root, step) {
    const bar = /** @type {HTMLElement | null} */ (root.querySelector('.m-reader-bar'));
    if (!bar) return;
    keepRoom(root, bar);
    /** @type {{ x: number, y: number, id: number } | null} */
    let start = null;
    let swallow = false;
    bar.addEventListener('pointerdown', function (e) {
      start = e.isPrimary ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null;
    });
    bar.addEventListener('pointercancel', function () {
      start = null;
    });
    bar.addEventListener('pointerup', function (e) {
      const from = start;
      start = null;
      if (!from || from.id !== e.pointerId) return;
      const dx = e.clientX - from.x;
      if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(e.clientY - from.y) * 1.5) return;
      swallow = true;
      setTimeout(function () {
        swallow = false;
      }, 400);
      const dir = dx < 0 ? 1 : -1;
      if (step(dir)) slideIn(bar, dir);
    });
    // The tap a swipe ends on is not a tap.
    bar.addEventListener(
      'click',
      function (e) {
        if (!swallow) return;
        swallow = false;
        e.stopPropagation();
        e.preventDefault();
      },
      true,
    );
  }

  return { wire: wire };
})();

window.MGradeReaderBar = MGradeReaderBar; // bridge until the classic files that read it import it
