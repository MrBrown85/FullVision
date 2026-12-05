// @ts-check
/* rec-glide.js — on Your Recording, a part that changes place glides from
   where it was to where it lands (docs/design.md, Motion: FLIP, about 220 ms,
   transform only, the app's ease, nothing fades; artboard 15: "220 ms for a
   part gliding to its new place"). Reduce Motion: the parts take their places
   at once and fade up there (150 ms), none of them moving.

   A move is drawn at once in its new order (`moved`), before the server
   answers, so a dragged row is never put back where it started while the
   answer is on its way. The screen is drawn again when the answer comes; a
   glide still running then goes on on the new row from the same moment of the
   same clock, so the second draw neither restarts it nor cuts it short. A
   refusal draws the old order again, and the parts glide back.

   Only the parts whose place in the order changed glide. A part a partner
   added appears (the page does not animate arrivals); the rows a drag already
   moved aside are where they land and do not move again. Each glide is an
   ordinary Element.animate on the browser's animation clock, never ended by a
   timer of its own, so shared/motion-safety.js finishes it if that clock
   stalls. A gliding row takes no taps (`is-gliding`, s/rec-list.css).

   RecGlide.moved(R, id, before)   the move, drawn now in its new order
   RecGlide.drawn(root)            after every draw of the student page
   RecGlide.order(parts, id, before)  the parts with one moved before another (null: the end) */
window.RecGlide = (function () {
  'use strict';

  var MS = 220;
  const FADE_MS = 150; // Reduce Motion: --motion-fast
  var EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)'; // --motion-ease, when the page does not say

  /** @typedef {{ anim: Animation, dy: number, node: Element }} Run
   * @typedef {{ order: string[], at: Record<string, number>, runs: Record<string, Run> }} Seen */
  /** @type {Seen | null} */ var last = null; // the list as it was last drawn
  /** @type {Seen | null} */ var armed = null; // the list as it stood when a move was made
  var refocus = { sel: '', draws: 0 }; // the handle moved by its arrow keys, for the draws of that move

  function reduced() {
    try {
      return !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      return false;
    }
  }

  function ease() {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue('--motion-ease').trim();
      return v || EASE;
    } catch (e) {
      return EASE;
    }
  }

  /** @param {any[]} parts @param {string} id @param {string | null} before */
  function order(parts, id, before) {
    var p = parts.filter(x => x.id === id)[0];
    if (!p) return parts.slice();
    var out = parts.filter(x => x.id !== id);
    var at = before ? out.findIndex(x => x.id === before) : -1;
    out.splice(at < 0 ? out.length : at, 0, p);
    return out;
  }

  /** Each row's top within its list, as it is seen now (a drag's or a glide's transform included). @param {Element | null} list */
  function measure(list) {
    /** @type {Seen} */
    var out = { order: [], at: {}, runs: {} };
    if (!list) return out;
    var box = list.getBoundingClientRect();
    // Text Size zooms the page (s/student.css): a transform is in the row's own pixels, the box in the screen's.
    var k = /** @type {HTMLElement} */ (list).offsetHeight
      ? box.height / /** @type {HTMLElement} */ (list).offsetHeight
      : 1;
    list.querySelectorAll('li[data-part]').forEach(function (row) {
      var id = /** @type {HTMLElement} */ (row).dataset.part || '';
      out.order.push(id);
      out.at[id] = (row.getBoundingClientRect().top - box.top) / (k || 1);
    });
    return out;
  }

  /** How far a running glide still holds its row from its place. @param {Run | undefined} run */
  function shift(run) {
    if (!run) return 0;
    try {
      var p = run.anim.effect ? run.anim.effect.getComputedTiming().progress : null;
      return typeof p === 'number' && run.anim.playState !== 'finished' ? run.dy * (1 - p) : 0;
    } catch (e) {
      return 0;
    }
  }

  /** The ids whose place among the parts in both lists changed. @param {string[]} was @param {string[]} now */
  function reordered(was, now) {
    var both = now.filter(id => was.indexOf(id) >= 0);
    var before = was.filter(id => both.indexOf(id) >= 0);
    /** @type {Record<string, boolean>} */
    var out = {};
    both.forEach((id, i) => {
      if (before[i] !== id) out[id] = true;
    });
    return out;
  }

  /** @param {Element} row @param {number} dy @param {Animation | null} from a glide to go on with, on the same clock */
  function glide(row, dy, from) {
    row.classList.add('is-gliding');
    const calm = reduced();
    const a = row.animate(
      calm ? [{ opacity: 0.45 }, { opacity: 1 }] : [{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }],
      { duration: calm ? FADE_MS : MS, easing: ease() },
    );
    if (from && from.startTime != null) a.startTime = from.startTime;
    else if (from && typeof from.currentTime === 'number') a.currentTime = from.currentTime;
    var done = () => row.classList.remove('is-gliding');
    a.addEventListener('finish', done);
    a.addEventListener('cancel', done);
    return { anim: a, dy: calm ? 0 : dy, node: row };
  }

  /** @param {Run} run */
  function running(run) {
    return run.anim.playState === 'running' || run.anim.pending;
  }

  /** After every draw: the rows whose place changed glide there. @param {Element} root */
  function drawn(root) {
    var list = root && root.querySelector ? root.querySelector('.sp-rec-list') : null;
    var was = armed || last;
    var old = last ? last.runs : {};
    armed = null;
    var now = measure(list);
    var moved = was ? reordered(was.order, now.order) : {};
    (list ? list.querySelectorAll('li[data-part]') : []).forEach(function (row) {
      var id = /** @type {HTMLElement} */ (row).dataset.part || '';
      var run = old[id];
      if (!was || !(id in was.at)) return;
      if (run && run.node === row) return void (now.runs[id] = run);
      if (run && running(run) && !moved[id] && Math.abs((last ? last.at[id] : NaN) - now.at[id]) < 0.5) {
        now.runs[id] = glide(row, run.dy, run.anim); // drawn again mid-glide: the same glide goes on
        return;
      }
      var dy = was.at[id] + (was === last ? shift(run) : 0) - now.at[id];
      if (moved[id] && Math.abs(dy) >= 0.5) now.runs[id] = glide(row, dy, null);
    });
    // The rows drawn over are gone: their glides end where they would have (finished, never cancelled).
    Object.keys(old).forEach(function (id) {
      if (now.runs[id] !== old[id] && running(old[id])) old[id].anim.finish();
    });
    last = list ? now : null;
    keepFocus(root);
  }

  /** The draw when the server answers a move does not take the focus off the handle that was moved. @param {Element} root */
  function keepFocus(root) {
    if (!refocus.draws) return;
    refocus.draws -= 1;
    var at = document.activeElement;
    var el = /** @type {HTMLElement | null} */ (root && root.querySelector ? root.querySelector(refocus.sel) : null);
    if (el && (!at || at === document.body)) el.focus({ preventScroll: true });
  }

  /** A part moved: the screen is drawn now in the new order, and the rows glide. @param {any} R @param {string} id @param {string | null} before */
  function moved(R, id, before) {
    if (!R || !R.rec) return;
    var list = document.querySelector('.sp-rec-list');
    // Measured as seen: a drag's lift and a glide under way are where the rows start from.
    if (list) armed = measure(list);
    R.rec.parts = order(R.rec.parts, id, before);
    var held = /** @type {HTMLElement | null} */ (document.activeElement);
    var hid = held && held.classList.contains('sp-rec-handle') ? held.dataset.handle || '' : '';
    // The handle moved by its arrow keys keeps the focus, so the next press moves it again.
    var keep = hid ? '[data-handle="' + hid.replace(/["\\]/g, '') + '"]' : '';
    refocus = { sel: keep, draws: keep ? 2 : 0 };
    window.RecStudent.paint(keep);
  }

  return { moved: moved, drawn: drawn, order: order };
})();
