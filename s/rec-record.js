// @ts-check
/* rec-record.js — Record Here (artboards 8 and 28, the script's controls from
   11): the big timer, the live bars, Pause in the middle, Stop at the top right, Cancel, and
   "Show My Script" when the student has Write It Here writing for this piece;
   "We Can't Hear You" when the microphone is quiet; the teacher's Maximum
   Length beside the timer, a warning only (s/rec-limit.js). The microphone is
   shared/audio-recorder.js, which keeps what it hears on the device every few
   seconds, so a call or a crash loses only the last moments (s/rec-trouble.js
   is what the student sees then).

   Once the screen is drawn, the timer, bars, pause label, warning and script
   change in place: drawing it again would put the script back at the top. */
import { esc } from '../shared/html.js';

export const RecRecord = (function () {
  'use strict';
  var U = window.RecUi;
  var BARS = 60;

  /** @param {any} S @param {any} R */
  function keyOf(S, R) {
    return 'fvrec:' + S.page.student.id + ':' + R.aid;
  }

  /** @param {string} id */
  function el(id) {
    return document.getElementById(id);
  }

  /** The part's place in the list while recording. @param {any} R */
  function numberOf(R) {
    if (R.replacing) {
      var i = R.rec.parts.findIndex((/** @type {any} */ p) => p.id === R.replacing);
      if (i >= 0) return i + 1;
    }
    return R.rec.parts.length + (R.uploads || []).length + 1;
  }

  /** @param {any} live @param {number} n */
  function waveHtml(live, n) {
    var h = live.hist.slice(-n);
    var out = '';
    for (var i = 0; i < n; i++)
      out +=
        i < h.length ? '<i class="on" style="height:' + Math.max(3, Math.round(h[i] * 116)) + 'px"></i>' : '<i></i>';
    return out;
  }

  /** The words that tell what is happening: a dot and a word, never colour alone. @param {any} live */
  function status(live) {
    return (
      '<span class="sp-rec-dot"></span><span data-rstatus>' +
      (live.state === 'paused' ? 'Paused' : 'Recording') +
      '</span>'
    );
  }

  function quiet(/** @type {any} */ live) {
    return (
      '<div class="sp-rec-warn" id="sp-rec-quiet" role="alert"' +
      (live.quiet ? '' : ' hidden') +
      '>' +
      U.icon('speakerOff', 22, 2) +
      '<div><strong>We Can’t Hear You</strong><span>Check your microphone isn’t muted or covered, then keep talking.</span></div></div>'
    );
  }

  function ask() {
    return (
      '<div class="sp-rec-warn sp-rec-ask-bar" id="sp-rec-ask" hidden><div><strong>Throw Away This Recording?</strong></div>' +
      '<div class="sp-rec-rename-btns">' +
      U.btn('line', 'rec-cancel-no', 'mic', 'Keep Recording', ' style="min-height:44px"') +
      U.btn('danger', 'rec-cancel-yes', 'trash', 'Throw It Away', ' style="min-height:44px"') +
      '</div></div>'
    );
  }

  /** @param {boolean} on */
  function switchRow(on) {
    return (
      '<button type="button" class="sp-rec-switch-row sp-rec-script-switch" role="switch" aria-checked="' +
      on +
      '" data-act="rec-script-toggle">' +
      '<span class="sp-rec-switch-label">' +
      U.icon('script', 20, 2) +
      'Show My Script</span><span class="sp-rec-switch' +
      (on ? ' on' : '') +
      '" aria-hidden="true"></span></button>'
    );
  }

  /** The main control, Pause in the middle (Colin, Dec 4 2026: "replace the stop button with pause"): a white circle with
      dark bars, and once paused a red dot with "Keep Recording". Stop is at the top right, away from it. @param {boolean} big @param {boolean} paused */
  function controls(big, paused) {
    return (
      '<div class="sp-rec-mid' +
      (big ? '' : ' sp-rec-mid-sm') +
      '"><button type="button" class="sp-rec-big" data-act="rec-pause" aria-label="' +
      (paused ? 'Keep Recording' : 'Pause') +
      '">' +
      '<span class="sp-rec-big-bars" aria-hidden="true"><i></i><i></i></span><span class="sp-rec-big-dot" aria-hidden="true"></span></button>' +
      '<span class="sp-rec-big-word"><span class="when-rec">Pause</span><span class="when-paused">Keep Recording</span></span></div>'
    );
  }

  /** Stop, a solid red button with a white square at the top right of the header. */
  function stopTop() {
    return (
      '<button type="button" class="sp-rec-stop-top" data-act="rec-stop" aria-label="Stop and save this part">' +
      '<span class="sp-rec-sq" aria-hidden="true"></span>Stop</button>'
    );
  }

  /** The screen with its script showing (artboard 11). @param {any} R @param {any} live */
  function withScript(R, live) {
    var title =
      '<span class="sp-rec-dot"></span><span class="sp-rec-nav-title sp-rec-num" id="sp-rec-title" tabindex="-1">' +
      esc('Part ' + numberOf(R)) +
      ' · <span data-rtime>0:00</span></span>';
    return (
      '<header class="sp-rec-nav sp-rec-nav-mid"><button type="button" class="sp-rec-cancel" data-act="rec-cancel">Cancel</button>' +
      '<div class="sp-rec-nav-live">' +
      title +
      '</div>' +
      stopTop() +
      '</header>' +
      switchRow(true) +
      window.RecLimit.html(R) +
      quiet(live) +
      ask() +
      '<div class="sp-rec-prompter">' +
      window.RecScript.html(live, live.lines) +
      '</div>' +
      controls(false, live.state === 'paused')
    );
  }

  /** The plain screen (artboard 8). @param {any} R @param {any} live */
  function plain(R, live) {
    return (
      U.nav({ cancel: 'rec-cancel', title: 'Part ' + numberOf(R), sub: R.title, center: true, right: stopTop() }) +
      (live.lines ? switchRow(false) : '') +
      quiet(live) +
      ask() +
      '<div class="sp-rec-stage"><div class="sp-rec-state">' +
      status(live) +
      '</div>' +
      '<div class="sp-rec-clock"><div class="sp-rec-time" data-rtime role="timer" aria-live="off">0:00</div>' +
      window.RecLimit.html(R) +
      '</div>' +
      '<div class="sp-rec-wave-big" id="sp-rec-wave" aria-hidden="true">' +
      waveHtml(live, BARS) +
      '</div>' +
      controls(true, live.state === 'paused') +
      '</div>'
    );
  }

  /** @param {any} R */
  function html(R) {
    var live = R.live;
    if (!live || live.state === 'starting') {
      return (
        U.nav({ cancel: 'rec-cancel', title: 'Part ' + numberOf(R), sub: R.title, center: true }) +
        '<p class="sp-rec-wait" role="status">Opening your microphone…</p>'
      );
    }
    if (live.state === 'ready') return window.RecReady.html(R, live);
    var scripted = live.lines && live.script.on;
    return (
      '<div class="sp-rec-live' +
      (live.state === 'paused' ? ' is-paused' : '') +
      (live.fresh ? ' is-fresh' : '') +
      (scripted ? ' has-script' : '') +
      '" aria-live="off">' +
      (scripted ? withScript(R, live) : plain(R, live)) +
      '</div>'
    );
  }

  /** Puts the time, bars and words where they are now. @param {any} R */
  function tick(R) {
    var live = R.live;
    if (!live || !live.handle) return;
    var t = window.RecordingModel.fmt(live.handle.time());
    document.querySelectorAll('[data-rtime]').forEach(function (n) {
      n.textContent = t;
    });
    window.RecLimit.tick(R);
  }

  /** @param {any} R @param {number} l */
  function level(R, l) {
    var live = R.live;
    if (live && live.state === 'ready') return window.RecReady.level(R, l);
    if (!live || live.state !== 'recording') return;
    live.hist.push(l);
    if (live.hist.length > BARS) live.hist.shift();
    var big = el('sp-rec-wave');
    if (big) {
      for (var i = 0; i < big.children.length; i++) {
        var c = /** @type {HTMLElement} */ (big.children[i]);
        var has = i < live.hist.length;
        c.className = has ? 'on' : '';
        c.style.height = has ? Math.max(3, Math.round(live.hist[i] * 116)) + 'px' : '';
      }
    }
    if (live.quiet && l > 0.05) {
      live.quiet = false;
      var q = el('sp-rec-quiet');
      if (q) q.hidden = true;
    }
  }

  /** @param {any} R */
  function showQuiet(R) {
    if (!R.live) return;
    if (R.live.state === 'ready') return window.RecReady.quiet(R);
    R.live.quiet = true;
    var q = el('sp-rec-quiet');
    if (q) q.hidden = false;
  }

  /** Pause or carry on, changed in place. @param {any} R */
  function togglePause(R) {
    var live = R.live;
    if (!live || !live.handle) return;
    if (live.state === 'recording') {
      live.handle.pause();
      live.state = 'paused';
    } else if (live.state === 'paused') {
      live.handle.resume();
      live.state = 'recording';
    }
    var box = document.querySelector('.sp-rec-live');
    if (box) box.classList.toggle('is-paused', live.state === 'paused');
    var big = document.querySelector('.sp-rec-big');
    if (big) big.setAttribute('aria-label', live.state === 'paused' ? 'Keep Recording' : 'Pause');
    document.querySelectorAll('[data-rstatus]').forEach(function (n) {
      n.textContent = live.state === 'paused' ? 'Paused' : 'Recording';
    });
  }

  /** After a draw: the script starts moving, the timer is put right. @param {any} R */
  function drawn(R) {
    var live = R.live;
    window.RecScript.stop();
    if (R.step !== 'record' || !live || !live.handle) return;
    tick(R);
    live.fresh = false;
    if (live.state === 'ready') return;
    if (live.lines && live.script.on) window.RecScript.run(live, () => live.state === 'recording');
  }

  return {
    html: html,
    tick: tick,
    level: level,
    showQuiet: showQuiet,
    togglePause: togglePause,
    drawn: drawn,
    keyOf: keyOf,
    numberOf: numberOf,
    switchRow: switchRow,
  };
})();

window.RecRecord = RecRecord; // bridge until the classic files that read it import it
