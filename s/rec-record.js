// @ts-check
/* rec-record.js — Record Here (artboards 8 and 28, the script's controls from
   11): the big timer, the live bars, Pause, the round Stop, Cancel, and
   "Show My Script" when the student has Write It Here writing for this piece;
   "We Can't Hear You" when the microphone is quiet; the teacher's Maximum
   Length beside the timer, a warning only (s/rec-limit.js). The microphone is
   shared/audio-recorder.js, which keeps what it hears on the device every few
   seconds, so a call or a crash loses only the last moments (s/rec-trouble.js
   is what the student sees then).

   Once the screen is drawn, the timer, bars, pause label, warning and script
   change in place: drawing it again would put the script back at the top. */
window.RecRecord = (function () {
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

  /** @param {any} live */
  function miniLevels(live) {
    var h = live.hist.slice(-5);
    while (h.length < 5) h.unshift(0);
    return U.levelBars(h, 'sp-rec-mini');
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

  /** @param {boolean} big */
  function controls(big) {
    var pause =
      '<button type="button" class="sp-btn sp-btn-quiet sp-rec-btn" data-act="rec-pause" style="' +
      (big ? '' : 'min-height:56px') +
      '">' +
      '<span class="when-rec">' +
      U.icon('pause', 20, 2.2) +
      'Pause</span><span class="when-paused">' +
      U.icon('mic', 20, 2) +
      'Keep Going</span></button>';
    if (big) return '<div class="sp-rec-controls">' + pause + '</div>';
    return (
      '<div class="sp-rec-controls">' +
      pause +
      '<button type="button" class="sp-btn sp-rec-stop-wide" data-act="rec-stop"><span class="sp-rec-sq"></span>Stop</button></div>'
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
      miniLevels(live) +
      '</header>' +
      switchRow(true) +
      window.RecLimit.html(R) +
      quiet(live) +
      ask() +
      '<div class="sp-rec-prompter">' +
      window.RecScript.html(live, live.lines) +
      '</div>' +
      controls(false)
    );
  }

  /** The plain screen (artboard 8). @param {any} R @param {any} live */
  function plain(R, live) {
    return (
      U.nav({ cancel: 'rec-cancel', title: 'Part ' + numberOf(R), sub: R.title, center: true }) +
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
      '<div class="sp-rec-stop-wrap"><button type="button" class="sp-rec-stop" data-act="rec-stop" aria-label="Stop and save this part"><span></span></button><span class="sp-rec-stop-word">Stop</span></div></div>' +
      controls(true)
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
    var scripted = live.lines && live.script.on;
    return (
      '<div class="sp-rec-live' +
      (live.state === 'paused' ? ' is-paused' : '') +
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
    var mini = el('sp-rec-mini');
    if (mini) {
      var h = live.hist.slice(-5);
      for (var k = 0; k < mini.children.length; k++)
        /** @type {HTMLElement} */ (mini.children[k]).style.height =
          Math.round(6 + (h[k - 5 + h.length] || 0) * 14) + 'px';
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
