// @ts-check
/* ── assign-calendar-rules.js — what a change to a bar does ────────────
   Pure: the rules a drag, an arrow key or a typed date follows
   (docs/plans/assignments-calendar-plan.md, section B, Dragging), so the
   calendar shows before a save returns exactly what the server will keep
   (migration 2026120201):

   - Due is never before Assigned, and Assigned never after Due.
   - Due moved past the Until day makes Late Work Yes, Marked Late.
   - Until moved back onto Due makes Late Work No; it is never before Due.
   - Until moved on Until End of Term ('term') makes it a plain Until day;
     a Due date moved on 'term' keeps 'term' (the term's end follows it).
   - The open end of a bar with no due date sets one.
   - The middle of a bar moves every date together.

   A piece here is the calendar's piece (assign-calendar.js) with its
   stored setting: { id, a, d, close, late, until }, days as whole numbers
   (assign-calendar-layout.js), late the stored after_due ('keep', 'until',
   'stop', 'term' or another value, passed through untouched), until the
   stored Until day or null. kind: 'a' (Assigned), 'd' (Due), 'u' (Until),
   'setdue' (the open end of an undated bar), 'move' or 'nodue' (Remove
   Due Date, B3). */
export const AssignCalendarRules = (function () {
  'use strict';

  /** @typedef {{ a: number, d: number | null, late: string, until: number | null, close?: number | null, takes?: boolean }} Dates */

  /* The piece's dates after `kind` moves by `delta` days (or, for
     'setdue', to `delta` days after its date assigned). */
  /** @param {Dates} p @param {string} kind @param {number} delta @returns {Dates} */
  function apply(p, kind, delta) {
    var out = { a: p.a, d: p.d, late: p.late, until: p.until };
    if (kind === 'move') {
      out.a = p.a + delta;
      out.d = p.d == null ? null : p.d + delta;
      out.until = p.until == null ? null : p.until + delta;
      return out;
    }
    if (kind === 'a') {
      out.a = p.d == null ? p.a + delta : Math.min(p.a + delta, p.d);
      return out;
    }
    // Remove Due Date: an open bar from its date assigned; its late work stays as it is.
    if (kind === 'nodue') {
      out.d = null;
      return out;
    }
    if (kind === 'setdue') {
      out.d = p.a + Math.max(0, delta);
      return out;
    }
    if (p.d == null) return out;
    if (kind === 'd') {
      out.d = Math.max(p.a, p.d + delta);
      // Only where Late Work is shown (the piece takes work): otherwise its setting is left as stored.
      if (p.takes !== false && out.late === 'until' && out.until != null && out.d > out.until) {
        out.late = 'keep';
        out.until = null;
      }
      return out;
    }
    if (kind === 'u') {
      // From the Until day, or the term's end for Until End of Term.
      var from = p.until != null ? p.until : p.close != null && isFinite(p.close) ? p.close : p.d;
      var day = Math.max(p.d, from + delta);
      if (day === p.d) {
        out.late = 'stop';
        out.until = null;
      } else {
        out.late = 'until';
        out.until = day;
      }
    }
    return out;
  }

  /** @param {Dates} x @param {Dates} y */
  function same(x, y) {
    return x.a === y.a && x.d === y.d && x.late === y.late && x.until === y.until;
  }

  /* The words of a change, for the line above the grid: "Moved the Due
     Date of Density Lab to Fri, Dec 4." day(n) names a day. */
  /** @param {string} title @param {string} kind @param {Dates} to @param {(n: number) => string} day @param {Dates} p what it was */
  function words(title, kind, to, day, p) {
    var t = '“' + (title || 'Untitled') + '”';
    if (kind === 'move') return 'Moved ' + t + ' to ' + day(to.a) + '.';
    if (kind === 'a') return 'Set Assigned for ' + t + ' to ' + day(to.a) + '.';
    if (kind === 'nodue') return 'Removed the due date of ' + t + '.';
    if (kind === 'd' || kind === 'setdue') {
      var due = 'Set Due for ' + t + ' to ' + day(/** @type {number} */ (to.d));
      return due + (to.late !== p.late ? '; Late Work is Yes, Marked Late.' : '.');
    }
    if (to.late === 'stop') return 'Set Late Work for ' + t + ' to No.';
    return 'Set Late Work for ' + t + ' to Until ' + day(/** @type {number} */ (to.until)) + '.';
  }

  /* What the pointer's label says while dragging. */
  /** @param {string} kind @param {Dates} to @param {(n: number) => string} day */
  function tag(kind, to, day) {
    if (kind === 'move') return day(to.a) + (to.d != null && to.d !== to.a ? ' to ' + day(to.d) : '');
    if (kind === 'a') return 'Assigned ' + day(to.a);
    if (kind === 'd' || kind === 'setdue') return 'Due ' + day(/** @type {number} */ (to.d));
    return to.late === 'stop' ? 'Late Work: No' : 'Until ' + day(/** @type {number} */ (to.until));
  }

  return { apply: apply, same: same, words: words, tag: tag };
})();

window.AssignCalendarRules = AssignCalendarRules; // bridge until the classic files that read it import it
