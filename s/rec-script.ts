// @ts-check
import type { RecScreen } from './rec.ts';
/* rec-script.js — "Show My Script" while recording (artboards 28 and 11): the
   student's own Write It Here writing for this piece, read from the writing
   already on the device (s/writing-drafts.js), drawn as lines in a card with
   the line being read in a band. A− and A+ change its size; Scroll by Itself
   moves it at Slow, Medium or Fast while the recording runs, and the student's
   own scrolling takes over from where they left it.

   The script's words are the student's, so they go in through esc; the
   scrolling and the band are changed in place, never by drawing again. */
import { esc } from '../shared/html.ts';
import type { RecLive } from './rec-flow.ts';

import type { StudentPageState } from './student.ts';
export const RecScript = (function () {
  'use strict';
  var U = window.RecUi;
  var SIZES = [16, 18, 20, 24, 28, 32];
  var SPEEDS = { slow: 14, medium: 28, fast: 48 }; // pixels a second at 20 px type
  var raf = 0;
  var pos = 0;
  var last = 0;

  /**
   * A send-shaped key for the writing already kept for this piece.
   **/
  function keyOf(S: StudentPageState, R: RecScreen) {
    return { id: R.aid, student: S.page!.student.id, real: !S.demo, revision: false };
  }

  /**
   * The script's lines, or null when this piece has no writing.
   **/
  function linesOf(S: StudentPageState, R: RecScreen) {
    var W = (window as any).Writing;
    var M = window.WritingModel;
    var d = W && W.on() ? W.draftOf(keyOf(S, R)) : null;
    if (!d || !d.chars || !M) return null;
    var lines = M.plainText(d.doc)
      .split(/\n+/)
      .map((t: string) => t.trim())
      .filter(Boolean);
    return lines.length ? lines : null;
  }

  /**
   * Asks for the writing, then calls back with its lines once (or null).
   **/
  function prefetch(S: StudentPageState, R: RecScreen, done: (lines: string[] | null) => void) {
    var W = (window as any).Writing;
    if (!W || !W.on()) return done(null);
    Promise.resolve(W.prefetch(keyOf(S, R))).then(
      function () {
        done(linesOf(S, R));
      },
      function () {
        done(null);
      },
    );
  }

  /**
   * The script card and its controls.
   **/
  function html(live: RecLive, lines: string[]) {
    var sc = live.script;
    var speed = { slow: 'Slow', medium: 'Medium', fast: 'Fast' } as Record<string, string>;
    return (
      '<div class="sp-rec-script-head"><span class="sp-rec-script-title">Your Script</span><div class="sp-rec-sizes">' +
      '<button type="button" class="sp-rec-size" data-act="rec-script-smaller" aria-label="Smaller text"' +
      (sc.size <= 0 ? ' disabled' : '') +
      '>A−</button>' +
      '<button type="button" class="sp-rec-size sp-rec-size-big" data-act="rec-script-larger" aria-label="Larger text"' +
      (sc.size >= SIZES.length - 1 ? ' disabled' : '') +
      '>A+</button></div></div>' +
      '<div class="sp-rec-script" id="sp-rec-script" tabindex="0" aria-label="Your script" style="font-size:' +
      SIZES[sc.size] +
      'px">' +
      lines.map(t => '<p class="sp-rec-line">' + esc(t) + '</p>').join('') +
      '</div>' +
      '<div class="sp-rec-script-foot"><button type="button" class="sp-rec-switch-row" role="switch" aria-checked="' +
      !!sc.auto +
      '" data-act="rec-script-auto">' +
      '<span class="sp-rec-switch' +
      (sc.auto ? ' on' : '') +
      '" aria-hidden="true"></span>Scroll by Itself</button>' +
      '<div class="sp-rec-seg" role="group" aria-label="Scroll speed">' +
      Object.keys(speed)
        .map(
          k =>
            '<button type="button" data-act="rec-script-speed" data-speed="' +
            k +
            '"' +
            (sc.speed === k ? ' aria-pressed="true"' : ' aria-pressed="false"') +
            '>' +
            speed[k] +
            '</button>',
        )
        .join('') +
      '</div></div>'
    );
  }

  /** Marks the line being read: the one across the card's upper third.*/
  function band(box: Element) {
    var at = box.getBoundingClientRect().top + box.clientHeight * 0.33;
    var found = false;
    box.querySelectorAll('.sp-rec-line').forEach(function (el) {
      var r = el.getBoundingClientRect();
      var now = !found && r.bottom > at;
      if (now) found = true;
      el.classList.toggle('is-now', now);
      el.classList.toggle('is-past', !found);
    });
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  /**
   * Starts moving the script while `moving()` says the recording is running.
   **/
  function run(live: RecLive, moving: () => boolean) {
    stop();
    var found = document.getElementById('sp-rec-script');
    if (!found) return;
    var box = found;
    pos = box.scrollTop;
    last = 0;
    band(box);
    box.onscroll = function () {
      if (Math.abs(box.scrollTop - pos) > 2) pos = box.scrollTop;
      band(box);
    };
    function step(t: number) {
      if (!document.body.contains(box)) return;
      var sc = live.script;
      if (last && sc.auto && moving()) {
        pos = Math.min(
          box.scrollHeight,
          pos + (SPEEDS[sc.speed as 'slow'] * (SIZES[sc.size] / 20) * (t - last)) / 1000,
        );
        box.scrollTop = pos;
        band(box);
      }
      last = t;
      raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
  }

  /**
   * A press on the script's own controls, changed in place so the script keeps its place.
   **/
  function control(act: string, el: Element, R: RecScreen) {
    var live = R.live;
    if (!live || !live.script) return;
    var sc = live.script;
    if (act === 'rec-script-toggle') {
      sc.on = !sc.on;
      return window.RecStudent.paint();
    }
    if (act === 'rec-script-auto') {
      sc.auto = !sc.auto;
      el.setAttribute('aria-checked', String(sc.auto));
      var sw = el.querySelector('.sp-rec-switch');
      if (sw) sw.classList.toggle('on', sc.auto);
    }
    if (act === 'rec-script-speed') {
      sc.speed = el.getAttribute('data-speed') || 'medium';
      document
        .querySelectorAll('[data-act="rec-script-speed"]')
        .forEach(b => b.setAttribute('aria-pressed', String(b === el)));
    }
    if (act === 'rec-script-smaller' || act === 'rec-script-larger') {
      sc.size = Math.max(0, Math.min(SIZES.length - 1, sc.size + (act === 'rec-script-larger' ? 1 : -1)));
      var card = document.getElementById('sp-rec-script');
      if (card) card.style.fontSize = SIZES[sc.size] + 'px';
      var s1 = document.querySelector('[data-act="rec-script-smaller"]');
      var s2 = document.querySelector('[data-act="rec-script-larger"]');
      if (s1) (s1 as HTMLButtonElement).disabled = sc.size <= 0;
      if (s2) (s2 as HTMLButtonElement).disabled = sc.size >= SIZES.length - 1;
    }
  }

  /** A fresh script setting, on when there is a script. */
  function fresh() {
    return { on: true, size: 2, auto: false, speed: 'medium' };
  }

  return {
    control: control,
    linesOf: linesOf,
    prefetch: prefetch,
    html: html,
    run: run,
    stop: stop,
    fresh: fresh,
    SIZES: SIZES,
  };
})();

window.RecScript = RecScript; // bridge until the classic files that read it import it
