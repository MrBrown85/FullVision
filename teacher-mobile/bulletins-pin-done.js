// @ts-check
/* bulletins-pin-done.js — the tick at the end of the reminder's bar on the teacher's phone, as a student has it
   (s/bulletins.js pinDone; Colin, Dec 6 2026: "i just want the acknowledged button to clear it from the screen,
   just like the students", then "Yes, same as students").

   A tick hides the reminder from the bar on this phone only. The students still see it, and its bubble stays in
   the feed, marked Reminder. If another reminder is pinned, it takes the bar's place. The circle fills, the bar
   fades away (Reduce Motion: it only fades), and the feed under it stays where it is on screen.
   teacher-mobile/bulletins-bubbles.js draws the bar and calls these. */
export const MBulletinPinDone = (function () {
  'use strict';

  const KEY = 'fv-t-pins-done'; // the student page keeps its own, fv-s-pins-done

  /** The reminders ticked off the bar on this phone, by id. @returns {Record<string, number>} */
  function done() {
    try {
      const kept = JSON.parse(localStorage.getItem(KEY) || '{}');
      return kept && typeof kept === 'object' && !Array.isArray(kept) ? kept : {};
    } catch (e) {
      return {};
    }
  }

  /** @param {string} id */
  function keep(id) {
    const ids = Object.keys(done()).concat(id).slice(-200); // an old reminder has long since come off the bar
    try {
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(ids.map(k => [k, 1]))));
    } catch (e) {
      /* storage full or off: the bar still goes until the page is drawn again */
    }
  }

  /** Pinned again from ⋯ (bulletins-edit.js): its bar shows on this phone again. @param {string} id */
  function forget(id) {
    const ids = Object.keys(done()).filter(k => k !== id);
    try {
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(ids.map(k => [k, 1]))));
    } catch (e) {
      /* storage off: nothing was kept, so nothing hides it */
    }
  }

  /** The bulletins as the bar should see them: a ticked reminder reads as done. @param {any[]} items */
  function mark(items) {
    const ticked = done();
    return items.map(b => (ticked[b.id] ? Object.assign({}, b, { pin_done: true }) : b));
  }

  /**
   * A tick pressed: kept, then the bar fills its circle and fades, and `redraw` draws the next (or none), with the
   * feed held where it was on screen inside `scroller`.
   * @param {Element} tick @param {() => void} redraw @param {HTMLElement | null} scroller
   */
  function play(tick, redraw, scroller) {
    const id = tick.getAttribute('data-bulletin') || '';
    if (!id) return;
    keep(id);
    const bar = /** @type {HTMLElement | null} */ (tick.closest('.sp-bulletin-pinbar'));
    const feed = document.getElementById('m-bulletin-feed');
    let ran = false;
    const after = function () {
      if (ran) return;
      ran = true;
      const was = feed ? feed.getBoundingClientRect().top : 0;
      redraw();
      if (feed && scroller) scroller.scrollTop += feed.getBoundingClientRect().top - was;
      const next = /** @type {HTMLElement | null} */ (document.querySelector('.m-bubbles .sp-bulletin-pinbar-tick'));
      if (next) next.focus({ preventScroll: true });
    };
    if (!bar || typeof bar.animate !== 'function') return after();
    bar.classList.add('sp-bulletin-pinbar-ticked');
    const calm =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const a = bar.animate(
      calm
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [
            { opacity: 1, transform: 'scale(1)' },
            { opacity: 1, transform: 'scale(1)', offset: 0.45 },
            { opacity: 0, transform: 'scale(0.96)' },
          ],
      { duration: calm ? 150 : 380, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' },
    );
    a.onfinish = a.oncancel = after;
    setTimeout(after, 700);
  }

  return { mark: mark, play: play, forget: forget };
})();

window.MBulletinPinDone = MBulletinPinDone; // bridge until the classic files that read it import it
