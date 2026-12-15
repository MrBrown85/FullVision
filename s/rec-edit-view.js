// @ts-check
/* rec-edit-view.js — Edit a Part (artboard 31; measurements from 15 and 16):
   the nav with Cancel, ⋯ and Done, the playhead's time and what the part keeps,
   the tall waveform with its two end handles and the trimmed ends greyed, the
   play row, Start Here, End Here, Cut Selection and Undo; Split and the two
   ends of a selection sit behind ⋯ (every drag has a tap way).

   `html(E)` draws the screen once. After that nothing is drawn again: `sync`
   puts the numbers, the grey, the handles and the buttons where the state is
   now, so the waveform never redraws while playing or while an end is dragged.
   The state `E` is s/rec-edit.js's. */
import { esc } from '../shared/html.js';

export const RecEditView = (function () {
  'use strict';
  var I = window.RecIcons;
  var HEIGHT = 150;
  var BARS = 72; // the artboard draws 70 bars 3 px wide; more would shrink to nothing between their 2 px gaps
  const fmt = window.RecUi.fmt;

  /** A handle on one end of what is kept: a slider a pointer or the arrow keys move. @param {string} edge */
  function handle(edge) {
    return (
      '<div class="sp-rec-ed-handle sp-rec-ed-h-' +
      edge +
      '" data-edge="' +
      edge +
      '" role="slider" tabindex="0" aria-orientation="horizontal" aria-label="' +
      (edge === 'start' ? 'Start handle' : 'End handle') +
      '"><i></i></div>'
    );
  }

  /** The two round buttons beside Play, and Play. */
  function transport() {
    return (
      '<div class="sp-rec-ed-transport"><button type="button" class="sp-rec-ed-skip" data-act="rec-ed-back5" aria-label="Back 5 seconds">' +
      I.icon('back5', 22, 2) +
      '</button><button type="button" class="sp-rec-ed-playbtn" data-act="rec-ed-play" data-ed="play" aria-label="Play"><span class="on">' +
      window.RecUi.play(28) +
      '</span><span class="off">' +
      I.icon('pause', 28, 2.6) +
      '</span></button><button type="button" class="sp-rec-ed-skip" data-act="rec-ed-fwd5" aria-label="Forward 5 seconds">' +
      I.icon('fwd5', 22, 2) +
      '</button></div>'
    );
  }

  /** The three edits that need the playhead or a selection. */
  function buttons() {
    return (
      '<div class="sp-rec-ed-grid">' +
      I.btn('sp-btn-tint sp-rec-ed-b', 'rec-ed-start', 'startHere', 'Start Here') +
      I.btn('sp-btn-tint sp-rec-ed-b', 'rec-ed-end', 'endHere', 'End Here') +
      I.btn('sp-btn-line sp-rec-ed-b sp-rec-ed-wide2', 'rec-ed-cut', 'scissors', 'Cut Selection', ' data-ed="cut"') +
      '</div>'
    );
  }

  /** What ⋯ opens. */
  function menu() {
    var item = function (/** @type {string} */ act, /** @type {string} */ ic, /** @type {string} */ label) {
      return (
        '<button type="button" role="menuitem" class="sp-rec-menu-item" data-act="' +
        act +
        '">' +
        I.icon(ic, 20, 2) +
        esc(label) +
        '</button>'
      );
    };
    return (
      '<div class="sp-rec-ed-scrim" data-act="rec-ed-menu-close" data-ed="scrim" hidden></div>' +
      '<div class="sp-rec-menu sp-rec-ed-menu" role="menu" aria-label="More edits" data-ed="menu" hidden>' +
      item('rec-ed-split', 'split', 'Split Here') +
      item('rec-ed-selfrom', 'startHere', 'Select From Here') +
      item('rec-ed-selto', 'endHere', 'Select Up to Here') +
      '</div>'
    );
  }

  /** The whole screen. @param {any} E */
  function html(E) {
    var M = window.RecordingModel;
    var name = M.label(E.part, E.n);
    return (
      '<header class="sp-rec-nav sp-rec-ed-nav"><button type="button" class="sp-rec-cancel" data-act="rec-ed-cancel">Cancel</button>' +
      '<h1 class="sp-rec-nav-title sp-rec-ed-title" id="sp-rec-title" tabindex="-1">' +
      esc('Edit ' + name) +
      '</h1><button type="button" class="sp-rec-ed-more" data-act="rec-ed-menu" aria-label="More edits" aria-haspopup="menu" aria-expanded="false">' +
      I.DOTS +
      '</button><button type="button" class="sp-rec-ed-done" data-act="rec-ed-done" data-ed="done">Done</button>' +
      menu() +
      '</header>' +
      '<div class="sp-rec-body sp-rec-ed"><div class="sp-rec-ed-top"><span class="sp-rec-ed-time" data-ed="time" role="timer" aria-live="off">0:00</span>' +
      '<span class="sp-rec-ed-keeps" data-ed="keeps"></span></div>' +
      '<div class="sp-rec-ed-card"><div class="sp-rec-ed-wave" data-ed="wave" tabindex="0" role="slider" aria-label="Playhead" aria-orientation="horizontal">' +
      window.AudioWave.html(window.RecEditMath.bars(E.part.peaks, BARS), { height: HEIGHT }) +
      handle('start') +
      handle('end') +
      '</div><div class="sp-rec-ed-axis" aria-hidden="true"><span>' +
      fmt(0) +
      '</span><span>' +
      fmt(E.part.ms / 2) +
      '</span><span>' +
      fmt(E.part.ms) +
      '</span></div></div>' +
      transport() +
      buttons() +
      '<p class="sp-rec-ed-note" data-ed="note" role="status" hidden></p>' +
      '<p class="sp-send-msg sp-msg sp-rec-ed-msg" data-ed="msg" role="alert" hidden></p>' +
      I.btn('sp-btn-quiet sp-rec-ed-undo', 'rec-ed-undo', 'undo2', 'Undo', ' data-ed="undo"') +
      '</div>'
    );
  }

  /** @param {Element} root @param {string} key @returns {HTMLElement | null} */
  function part(root, key) {
    return /** @type {HTMLElement | null} */ (root.querySelector('[data-ed="' + key + '"]'));
  }

  /** @param {HTMLElement | null} el @param {string} text */
  function say(el, text) {
    if (!el) return;
    el.textContent = text;
    el.hidden = !text;
  }

  /** The fraction (0-1) a file time is along the part. @param {any} E @param {number} t */
  function frac(E, t) {
    return E.part.ms ? Math.min(1, Math.max(0, t / E.part.ms)) : 0;
  }

  /** The playhead, and what depends on it only (cheap enough for every frame of playing). @param {Element} root @param {any} E */
  function syncTime(root, E) {
    var time = part(root, 'time');
    if (time) time.textContent = fmt(E.at);
    var wave = part(root, 'wave');
    if (wave) {
      window.AudioWave.paint(wave, { played: frac(E, E.at) });
      wave.setAttribute('aria-valuetext', fmt(E.at));
    }
  }

  /** Everything else: the ends, the grey, the selection, the buttons. @param {Element} root @param {any} E */
  function syncAll(root, E) {
    var Math2 = window.RecEditMath;
    var wave = part(root, 'wave');
    var sp = Math2.span(E.keep);
    if (wave) {
      var grey = Math2.trimmed(E.keep, E.part.ms).map(r => [frac(E, r[0]), frac(E, r[1])]);
      var sel = E.sel ? [frac(E, E.sel[0]), frac(E, E.sel[1])] : null;
      window.AudioWave.paint(wave, {
        trimmed: grey,
        loop: sel,
        boundaries: E.split == null ? [] : [frac(E, E.split)],
      });
      wave.querySelectorAll('[data-edge]').forEach(function (/** @type {any} */ h) {
        var start = h.dataset.edge === 'start';
        h.style.left = frac(E, sp[start ? 0 : 1]) * 100 + '%';
        h.setAttribute('aria-valuetext', fmt(sp[start ? 0 : 1]));
      });
    }
    say(part(root, 'keeps'), 'Keeps ' + fmt(sp[0]) + ' – ' + fmt(sp[1]));
    say(part(root, 'note'), E.split == null ? '' : 'Splits Into Two Parts at ' + fmt(E.split));
    say(part(root, 'msg'), E.msg || '');
    var cut = /** @type {HTMLButtonElement | null} */ (part(root, 'cut'));
    if (cut) cut.disabled = !E.sel;
    var undo = /** @type {HTMLButtonElement | null} */ (part(root, 'undo'));
    if (undo) undo.disabled = !E.hist.length;
    var done = /** @type {HTMLButtonElement | null} */ (part(root, 'done'));
    if (done) done.disabled = !!E.busy;
    var play = part(root, 'play');
    if (play) {
      play.classList.toggle('is-playing', !!E.playing);
      play.setAttribute('aria-label', E.playing ? 'Pause' : 'Play');
    }
    syncTime(root, E);
  }

  return { html: html, syncAll: syncAll, syncTime: syncTime, part: part, frac: frac };
})();

window.RecEditView = RecEditView; // bridge until the classic files that read it import it
