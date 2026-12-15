// @ts-check
/* rec-limit.js — the teacher's Maximum Length on Record Here (Colin, Dec 2: "Yes, warn only"). A recording never stops
   because of its length. Beside the timer: "Up to 5 min"; in the last 20 seconds "20 seconds left"; past the limit the
   timer turns orange: "You reached 5 min. You can keep going.", then "2 min past 5 min. You can keep going."

   The limit counts what the length card on Your Recording counts (s/rec-home.js): the student's own parts for "Each
   Student", everyone's for "In All", plus the parts still going up (until the saved part is in the list), less the part
   being recorded again. The words move
   on RecRecord's own clock (its tick), and a polite live region says the 20-second warning and going over once each.

   RecLimit.of(R) → { limit, before } in ms, or null with no limit; RecLimit.words(limit, before, ms) → { kind, text,
   say } (pure); RecLimit.html(R) for the screen; RecLimit.tick(R, ms) each tick. */
import { esc } from '../shared/html.js';

export const RecLimit = (function () {
  'use strict';
  var SOON = 20000;
  var M = () => window.RecordingModel;

  /** @param {any} R */
  function of(R) {
    var rec = R.rec;
    if (!rec || !rec.targetMs) return null;
    var each = rec.targetPer === 'each';
    var ups = R.uploads || [];
    /** @type {string[]} */
    var gone = ups.map((/** @type {any} */ u) => u.replaces).concat([R.replacing]);
    var before = M().total(
      rec.parts.filter((/** @type {any} */ p) => (!each || p.by === rec.me) && gone.indexOf(p.id) < 0),
    );
    /** @type {string[]} */
    var ids = rec.parts.map((/** @type {any} */ p) => p.id);
    ups.forEach(function (/** @type {any} */ u) {
      // Saved and in the list already: counted there, so not twice.
      if (u.partId && ids.indexOf(u.partId) >= 0) return;
      before += (u.take && Number(u.take.ms)) || 0;
    });
    return { limit: rec.targetMs, before: before };
  }

  /** @param {number} limit */
  function mins(limit) {
    return Math.round(limit / 60000) + ' min';
  }

  /** "Up to 5 min", or "3 min 8 sec left" when earlier parts already count. @param {number} limit @param {number} before */
  function upTo(limit, before) {
    if (!before) return 'Up to ' + mins(limit);
    var s = Math.floor((limit - before) / 1000);
    var m = Math.floor(s / 60);
    var sec = s % 60;
    return (m ? m + ' min' : '') + (m && sec ? ' ' : '') + (sec ? sec + ' sec' : '') + ' left';
  }

  /** What the line says with `ms` recorded in this part. Pure. @param {number} limit @param {number} before @param {number} ms */
  function words(limit, before, ms) {
    var left = limit - before - ms;
    if (left > SOON) return { kind: 'under', text: upTo(limit, before), say: '' };
    if (left > 0) {
      var s = Math.ceil(left / 1000);
      var soon = s + (s === 1 ? ' second left' : ' seconds left');
      return { kind: 'soon', text: soon, say: soon };
    }
    var over = Math.floor(-left / 60000);
    var keep = ' You can keep going.';
    var reached = 'You reached ' + mins(limit) + '.' + keep;
    return {
      kind: 'over',
      text: over ? over + ' min past ' + mins(limit) + '.' + keep : reached,
      say: reached,
    };
  }

  /** @param {any} R */
  function now(R) {
    var at = R.live && R.live.handle ? R.live.handle.time() : 0;
    var o = of(R);
    return o ? words(o.limit, o.before, at) : null;
  }

  /** The line beside the timer and its live region; '' with no limit. @param {any} R */
  function html(R) {
    var w = now(R);
    if (!w) return '';
    return (
      '<p class="sp-rec-limit" data-rlimit data-kind="' +
      w.kind +
      '">' +
      esc(w.text) +
      '</p><span class="sp-vh" data-rlimit-say aria-live="polite"></span>'
    );
  }

  /** Puts the line and the timer's colour where they are now, and says a warning the first time it comes. @param {any} R */
  function tick(R) {
    var live = R.live;
    var got = now(R);
    if (!got || !live) return;
    var w = got;
    document.querySelectorAll('[data-rlimit]').forEach(function (n) {
      if (n.textContent !== w.text) n.textContent = w.text;
      if (n.getAttribute('data-kind') !== w.kind) n.setAttribute('data-kind', w.kind);
    });
    document.querySelectorAll('[data-rtime]').forEach(function (n) {
      n.classList.toggle('is-over', w.kind === 'over');
    });
    var said = live.limitSaid || (live.limitSaid = {});
    if (!w.say || said[w.kind]) return;
    said[w.kind] = true;
    // Past the limit already, the 20-second warning is not said after it.
    if (w.kind === 'over') said.soon = true;
    var box = document.querySelector('[data-rlimit-say]');
    if (box) box.textContent = w.say;
  }

  return { of: of, words: words, html: html, tick: tick };
})();

window.RecLimit = RecLimit; // bridge until the classic files that read it import it
