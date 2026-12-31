// @ts-check
import type { RecScreen } from './rec.ts';
import type { RecLive } from './rec-flow.ts';
/* rec-ready.js — Get Ready, the screen between Record Here and the recording
   (Colin, Dec 4 2026: "add a layer before the audio recorder begins, too,
   because it's too sudden!"; docs/decisions/2026-12-04-record-get-ready.md).

   The microphone is already open here (the permission question and the
   blocked-microphone screen come first) and its level moves the rings, but the
   recorder is armed, not recording: nothing before the count is in the take.
   Start Recording counts 3, 2, 1 inside the button, one second each, and only
   then does RecFlow.go start the MediaRecorder on the open stream.

   "Microphone Working" turns on once sound is heard; the recorder's own quiet
   detection (shared/audio-recorder.js, about 8 s) turns it to "We Can’t Hear
   You" with the same amber words the recording screen uses.

   Once drawn, the rings, the words and the count change in place: the screen
   is not drawn again for them. Motion is in s/rec-live.css and is off with
   Reduce Motion. */
import type { StudentPageState } from './student.ts';
export const RecReady = (function () {
  'use strict';
  const U = window.RecUi;
  const HEARD = 0.05;
  const STEP_MS = 1000;

  /** Which words show under the rings, from what has been heard.*/
  function readyLine(live: RecLive) {
    if (live.count) return { kind: 'plain', words: 'Get Ready…' };
    if (live.heard) return { kind: 'heard', words: 'Microphone Working' };
    if (live.quiet) return { kind: 'quiet', words: 'No Sound Detected' };
    return { kind: 'plain', words: 'Speak to Test the Microphone' };
  }

  /** The words and the tick or the crossed-out microphone. Both icons are drawn once; paintStatus shows one.*/
  function readyLineHtml(live: RecLive) {
    const st = readyLine(live);
    return (
      '<span class="sp-rdy-' +
      st.kind +
      '" id="sp-rdy-st"><i class="sp-rdy-ico" data-rdy-ico="heard"' +
      (st.kind === 'heard' ? '' : ' hidden') +
      '>' +
      U.icon('check', 22, 2.6) +
      '</i><i class="sp-rdy-ico" data-rdy-ico="quiet"' +
      (st.kind === 'quiet' ? '' : ' hidden') +
      '>' +
      U.icon('micOff', 22, 2) +
      '</i><span id="sp-rdy-words">' +
      st.words +
      '</span></span>'
    );
  }

  function quietBox(live: RecLive) {
    return (
      '<div class="sp-rec-warn" id="sp-rec-quiet" role="alert"' +
      (live.quiet && !live.heard ? '' : ' hidden') +
      '>' +
      U.icon('speakerOff', 22, 2) +
      '<div><strong>No Sound Detected</strong><span>Check that the microphone is not muted or covered, then continue speaking.</span></div></div>'
    );
  }

  /**
   * The Get Ready screen.
   **/
  function html(R: RecScreen, live: RecLive) {
    const counting = !!live.count;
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
      readyLineHtml(live) +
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

  /** The words and the tick, changed in place.*/
  function paintStatus(live: RecLive) {
    const st = readyLine(live);
    const line = document.getElementById('sp-rdy-st');
    if (line) {
      line.className = 'sp-rdy-' + st.kind;
      line.querySelectorAll('[data-rdy-ico]').forEach(function (i) {
        (i as HTMLElement).hidden = i.getAttribute('data-rdy-ico') !== st.kind;
      });
    }
    const words = document.getElementById('sp-rdy-words');
    if (words) words.textContent = st.words;
    const box = document.querySelector('.sp-rdy');
    if (box) box.classList.toggle('is-heard', !!live.heard);
    const q = document.getElementById('sp-rec-quiet');
    if (q) q.hidden = !(live.quiet && !live.heard);
  }

  /**
   * The microphone's level, 0–1: the rings follow it; sound heard turns the tick on.
   **/
  function level(R: RecScreen, l: number) {
    const live = R.live;
    if (!live || live.state !== 'ready') return;
    live.lv = Math.min(1, Math.round(l * 25) / 10);
    const mic = document.getElementById('sp-rdy-mic');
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

  /** The recorder heard nothing for a while.*/
  function quiet(R: RecScreen) {
    const live = R.live;
    if (!live || live.state !== 'ready') return;
    live.quiet = true;
    live.heard = false;
    paintStatus(live);
  }

  /**
   * Start Recording was pressed: 3, 2, 1, then recording.
   **/
  function start(S: StudentPageState, R: RecScreen) {
    const live = R.live;
    if (!live || live.state !== 'ready' || live.count) return;
    live.count = 3;
    window.RecStudent.paint('#sp-rdy-go');
    live.countTimer = setInterval(function () {
      if (R.live !== live || live.state !== 'ready') return stop(live);
      live.count! -= 1;
      if (live.count! > 0) return show(live);
      stop(live);
      live.count = 0;
      window.RecFlow.go(S, R, live);
    }, STEP_MS);
  }

  /** The number in the button, changed in place.*/
  function show(live: RecLive) {
    const n = document.getElementById('sp-rdy-n');
    if (n) {
      n.textContent = String(live.count);
      n.style.animation = 'none'; // so the new number comes in again
      void n.offsetWidth;
      n.style.animation = '';
    }
    const b = document.getElementById('sp-rdy-go');
    if (b) b.setAttribute('aria-label', 'Starting in ' + live.count);
  }

  /** Stops the count (Cancel, the screen left, the microphone lost).*/
  function stop(live: RecLive) {
    if (!live) return;
    clearInterval(live.countTimer);
    live.countTimer = 0;
    if (live.state === 'ready') live.count = 0;
  }

  return { html: html, level: level, quiet: quiet, start: start, stop: stop };
})();

window.RecReady = RecReady; // bridge until the classic files that read it import it
