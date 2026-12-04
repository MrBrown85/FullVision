// @ts-check
/* rec-ready.js — Get Ready, the screen between Record Here and the recording
   (Colin, Dec 4 2026: "add a layer before the audio recorder begins, too,
   because it's too sudden!"; docs/decisions/2026-12-04-record-get-ready.md).

   The microphone is already open here (the permission question and the
   blocked-microphone screen come first) and its level moves the rings, but the
   recorder is armed, not recording: nothing before the count is in the take.
   Start Recording counts 3, 2, 1 inside the button, one second each, and only
   then does RecFlow.go start the MediaRecorder on the open stream.

   "We Can Hear You" turns on once sound is heard; the recorder's own quiet
   detection (shared/audio-recorder.js, about 8 s) turns it to "We Can’t Hear
   You" with the same amber words the recording screen uses.

   Once drawn, the rings, the words and the count change in place: the screen
   is not drawn again for them. Motion is in s/rec-live.css and is off with
   Reduce Motion. */
window.RecReady = (function () {
  'use strict';
  var U = window.RecUi;
  var HEARD = 0.05;
  var STEP_MS = 1000;

  /** @param {string} id */
  function el(id) {
    return document.getElementById(id);
  }

  /** The words and tick under the rings, from what has been heard. @param {any} live */
  // html-safe: fixed words and U.icon's fixed SVG; nothing from the student or the server.
  function readyStatusHtml(live) {
    if (live.count) return '<span class="sp-rdy-plain">Get Ready…</span>';
    if (live.heard) return '<span class="sp-rdy-heard">' + U.icon('check', 22, 2.6) + 'We Can Hear You</span>';
    if (live.quiet) return '<span class="sp-rdy-quiet">' + U.icon('micOff', 22, 2) + 'We Can’t Hear You</span>';
    return '<span class="sp-rdy-plain">Say Something to Test Your Microphone</span>';
  }

  /** @param {any} live */
  function quietBox(live) {
    return (
      '<div class="sp-rec-warn" id="sp-rec-quiet" role="alert"' +
      (live.quiet && !live.heard ? '' : ' hidden') +
      '>' +
      U.icon('speakerOff', 22, 2) +
      '<div><strong>We Can’t Hear You</strong><span>Check your microphone isn’t muted or covered, then keep talking.</span></div></div>'
    );
  }

  /** The Get Ready screen. @param {any} R @param {any} live */
  function html(R, live) {
    var counting = !!live.count;
    return (
      '<div class="sp-rec-live sp-rdy' +
      (live.heard ? ' is-heard' : '') +
      (counting ? ' is-counting' : '') +
      '" aria-live="off">' +
      U.nav({
        cancel: 'rec-cancel',
        title: 'Part ' + window.RecRecord.numberOf(R),
        sub: R.title,
        center: true,
      }) +
      quietBox(live) +
      '<div class="sp-rec-stage sp-rdy-stage">' +
      '<div class="sp-rdy-say" id="sp-rdy-say" role="status" aria-live="polite">' +
      readyStatusHtml(live) +
      '</div>' +
      '<div class="sp-rdy-mic" id="sp-rdy-mic" style="--lv:' +
      (live.lv || 0) +
      '" aria-hidden="true"><span class="sp-rdy-ring sp-rdy-ring-2"></span><span class="sp-rdy-ring sp-rdy-ring-1"></span><span class="sp-rdy-disc">' +
      U.icon('mic', 40, 2) +
      '</span></div>' +
      '<div class="sp-rdy-go-wrap"><button type="button" class="sp-rdy-go" id="sp-rdy-go" data-act="rec-go" aria-label="' +
      (counting ? 'Starting in ' + live.count : 'Start Recording') +
      '"' +
      (counting ? ' aria-disabled="true"' : '') +
      '>' +
      (counting ? '<b class="sp-rdy-n" id="sp-rdy-n">' + live.count + '</b>' : '<span class="sp-rdy-dot"></span>') +
      '</button>' +
      '<span class="sp-rdy-go-word"' +
      (counting ? ' hidden' : '') +
      ' id="sp-rdy-word">Start Recording</span></div></div></div>'
    );
  }

  /** The words and the tick, changed in place. @param {any} live */
  function paintStatus(live) {
    var say = el('sp-rdy-say');
    if (say) say.innerHTML = readyStatusHtml(live);
    var box = document.querySelector('.sp-rdy');
    if (box) box.classList.toggle('is-heard', !!live.heard);
    var q = el('sp-rec-quiet');
    if (q) q.hidden = !(live.quiet && !live.heard);
  }

  /** The microphone's level, 0–1: the rings follow it; sound heard turns the tick on. @param {any} R @param {number} l */
  function level(R, l) {
    var live = R.live;
    if (!live || live.state !== 'ready') return;
    live.lv = Math.min(1, Math.round(l * 25) / 10);
    var mic = el('sp-rdy-mic');
    if (mic) mic.style.setProperty('--lv', String(live.lv));
    if (l > HEARD) {
      live.quietAsk = false;
      if (!live.heard || live.quiet) {
        live.heard = true;
        live.quiet = false;
        paintStatus(live);
      }
    }
  }

  /** The recorder heard nothing for a while. @param {any} R */
  function quiet(R) {
    var live = R.live;
    if (!live || live.state !== 'ready') return;
    live.quiet = true;
    live.heard = false;
    paintStatus(live);
  }

  /** Start Recording was pressed: 3, 2, 1, then recording. @param {any} S @param {any} R */
  function start(S, R) {
    var live = R.live;
    if (!live || live.state !== 'ready' || live.count) return;
    live.count = 3;
    window.RecStudent.paint('#sp-rdy-go');
    live.countTimer = setInterval(function () {
      if (R.live !== live || live.state !== 'ready') return stop(live);
      live.count -= 1;
      if (live.count > 0) return show(live);
      stop(live);
      live.count = 0;
      window.RecFlow.go(S, R, live);
    }, STEP_MS);
  }

  /** The number in the button, changed in place. @param {any} live */
  function show(live) {
    var n = el('sp-rdy-n');
    if (n) {
      n.textContent = String(live.count);
      n.style.animation = 'none'; // so the new number comes in again
      void n.offsetWidth;
      n.style.animation = '';
    }
    var b = el('sp-rdy-go');
    if (b) b.setAttribute('aria-label', 'Starting in ' + live.count);
  }

  /** Stops the count (Cancel, the screen left, the microphone lost). @param {any} live */
  function stop(live) {
    if (!live) return;
    clearInterval(live.countTimer);
    live.countTimer = 0;
    if (live.state === 'ready') live.count = 0;
  }

  return { html: html, level: level, quiet: quiet, start: start, stop: stop };
})();
