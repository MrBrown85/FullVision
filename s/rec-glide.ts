// @ts-check
import type { RecScreen } from './rec.ts';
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
export type Run = { anim: Animation; dy: number; node: Element };
export type Seen = { order: string[]; at: Record<string, number>; runs: Record<string, Run> };

export const RecGlide = (function () {
  'use strict';

  const MS = 220;
  const FADE_MS = 150; // Reduce Motion: --motion-fast
  const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)'; // --motion-ease, when the page does not say

  let last: Seen | null = null; // the list as it was last drawn
  let armed: Seen | null = null; // the list as it stood when a move was made
  let refocus = { sel: '', draws: 0 }; // the handle moved by its arrow keys, for the draws of that move

  const reduced = window.MotionSafety.reduced;

  function ease() {
    try {
      const v = getComputedStyle(document.documentElement).getPropertyValue('--motion-ease').trim();
      return v || EASE;
    } catch (e) {
      return EASE;
    }
  }

  function order(parts: RecPart[], id: string, before: string | null) {
    const p = parts.filter(x => x.id === id)[0];
    if (!p) return parts.slice();
    const out = parts.filter(x => x.id !== id);
    const at = before ? out.findIndex(x => x.id === before) : -1;
    out.splice(at < 0 ? out.length : at, 0, p);
    return out;
  }

  /** Each row's top within its list, as it is seen now (a drag's or a glide's transform included).*/
  function measure(list: Element | null) {
    const out: Seen = { order: [], at: {}, runs: {} };
    if (!list) return out;
    const box = list.getBoundingClientRect();
    // Text Size zooms the page (s/student.css): a transform is in the row's own pixels, the box in the screen's.
    const k = (list as HTMLElement).offsetHeight ? box.height / (list as HTMLElement).offsetHeight : 1;
    list.querySelectorAll('li[data-part]').forEach(function (row) {
      const id = (row as HTMLElement).dataset.part || '';
      out.order.push(id);
      out.at[id] = (row.getBoundingClientRect().top - box.top) / (k || 1);
    });
    return out;
  }

  /** How far a running glide still holds its row from its place.*/
  function shift(run: Run | undefined) {
    if (!run) return 0;
    try {
      const p = run.anim.effect ? run.anim.effect.getComputedTiming().progress : null;
      return typeof p === 'number' && run.anim.playState !== 'finished' ? run.dy * (1 - p) : 0;
    } catch (e) {
      return 0;
    }
  }

  /**
   * The ids whose place among the parts in both lists changed.
   **/
  function reordered(was: string[], now: string[]) {
    const both = now.filter(id => was.indexOf(id) >= 0);
    const before = was.filter(id => both.indexOf(id) >= 0);
    const out: Record<string, boolean> = {};
    both.forEach((id, i) => {
      if (before[i] !== id) out[id] = true;
    });
    return out;
  }

  /**
   *@param from a glide to go on with, on the same clock
   */
  function glide(row: Element, dy: number, from: Animation | null) {
    row.classList.add('is-gliding');
    const calm = reduced();
    const a = row.animate(
      calm ? [{ opacity: 0.45 }, { opacity: 1 }] : [{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }],
      { duration: calm ? FADE_MS : MS, easing: ease() },
    );
    if (from && from.startTime != null) a.startTime = from.startTime;
    else if (from && typeof from.currentTime === 'number') a.currentTime = from.currentTime;
    const done = () => row.classList.remove('is-gliding');
    a.addEventListener('finish', done);
    a.addEventListener('cancel', done);
    return { anim: a, dy: calm ? 0 : dy, node: row };
  }

  function running(run: Run) {
    return run.anim.playState === 'running' || run.anim.pending;
  }

  /** After every draw: the rows whose place changed glide there.*/
  function drawn(root: Element) {
    const list = root && root.querySelector ? root.querySelector('.sp-rec-list') : null;
    const was = armed || last;
    const old = last ? last.runs : {};
    armed = null;
    const now = measure(list);
    const moved = was ? reordered(was.order, now.order) : {};
    (list ? list.querySelectorAll('li[data-part]') : []).forEach(function (row) {
      const id = (row as HTMLElement).dataset.part || '';
      const run = old[id];
      if (!was || !(id in was.at)) return;
      if (run && run.node === row) return void (now.runs[id] = run);
      if (run && running(run) && !moved[id] && Math.abs((last ? last.at[id] : NaN) - now.at[id]) < 0.5) {
        now.runs[id] = glide(row, run.dy, run.anim); // drawn again mid-glide: the same glide goes on
        return;
      }
      const dy = was.at[id] + (was === last ? shift(run) : 0) - now.at[id];
      if (moved[id] && Math.abs(dy) >= 0.5) now.runs[id] = glide(row, dy, null);
    });
    // The rows drawn over are gone: their glides end where they would have (finished, never cancelled).
    Object.keys(old).forEach(function (id) {
      if (now.runs[id] !== old[id] && running(old[id])) old[id].anim.finish();
    });
    last = list ? now : null;
    keepFocus(root);
  }

  /** The draw when the server answers a move does not take the focus off the handle that was moved.*/
  function keepFocus(root: Element) {
    if (!refocus.draws) return;
    refocus.draws -= 1;
    const at = document.activeElement;
    const el = (root && root.querySelector ? root.querySelector(refocus.sel) : null) as HTMLElement | null;
    if (el && (!at || at === document.body)) el.focus({ preventScroll: true });
  }

  /**
   * A part moved: the screen is drawn now in the new order, and the rows glide.
   **/
  function moved(R: RecScreen, id: string, before: string | null) {
    if (!R || !R.rec) return;
    const list = document.querySelector('.sp-rec-list');
    // Measured as seen: a drag's lift and a glide under way are where the rows start from.
    if (list) armed = measure(list);
    R.rec.parts = order(R.rec.parts, id, before);
    const held = document.activeElement as HTMLElement | null;
    const hid = held && held.classList.contains('sp-rec-handle') ? held.dataset.handle || '' : '';
    // The handle moved by its arrow keys keeps the focus, so the next press moves it again.
    const keep = hid ? '[data-handle="' + hid.replace(/["\\]/g, '') + '"]' : '';
    refocus = { sel: keep, draws: keep ? 2 : 0 };
    window.RecStudent.paint(keep);
  }

  return { moved: moved, drawn: drawn, order: order };
})();

window.RecGlide = RecGlide; // bridge until the classic files that read it import it
