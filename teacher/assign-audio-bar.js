// @ts-check
/* assign-audio-bar.js — the small bar Listen to All plays in (slice A6, artboard 49): whose recording it is,
   "2 of 4", the time, pause and next, and a close. It sits at the bottom of the page, over nothing a teacher
   is working in. AssignAudioPlay (assign-audio-play.js) paints it. */
export const AssignAudioBar = (function () {
  'use strict';
  var W = /** @type {any} */ (window);
  var ID = 'aa-bar';

  var NEXT =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4.5v15l10-7.5z"/><path d="M19 5v14"/></svg>';
  var CLOSE =
    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18"/><path d="M6 6l12 12"/></svg>';

  function open() {
    if (document.getElementById(ID)) return;
    var el = document.createElement('div');
    el.id = ID;
    el.className = 'aa-bar';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', 'Listen to All');
    // html-safe: fixed words and icons; the name and time are set as text by paint
    el.innerHTML =
      '<button type="button" class="aa-bar-play" data-action="aaBarPlay" aria-label="Pause">' +
      W.AssignAudio.ICON.pause +
      '</button>' +
      '<span class="aa-bar-who"><b class="aa-bar-name"></b><span class="aa-bar-count"></span></span>' +
      '<span class="aa-bar-time"></span>' +
      '<button type="button" class="aa-bar-btn" data-action="aaBarNext">' +
      NEXT +
      'Next</button>' +
      '<button type="button" class="aa-bar-x" data-action="aaBarClose" aria-label="Close">' +
      CLOSE +
      '</button>';
    document.body.appendChild(el);
  }

  function close() {
    var el = document.getElementById(ID);
    if (el) el.remove();
  }

  /** Text is written only when it changed, so a frame that changes nothing costs no layout. @param {Element} el @param {string} sel @param {string} text */
  function setText(el, sel, text) {
    var n = /** @type {any} */ (el.querySelector(sel));
    if (n.textContent !== text) n.textContent = text;
  }

  /** @param {{ playing:boolean, at:number, total:number, rec:any, limit:number | null }} e @param {{ list:any[], i:number }} all */
  function paint(e, all) {
    var el = document.getElementById(ID);
    if (!el) return;
    var M = W.AssignAudioModel;
    var play = /** @type {any} */ (el.querySelector('.aa-bar-play'));
    var label = e.playing ? 'Pause' : 'Play';
    if (play.getAttribute('aria-label') !== label) {
      play.setAttribute('aria-label', label);
      // html-safe: a fixed icon
      play.innerHTML = e.playing ? W.AssignAudio.ICON.pause : W.AssignAudio.ICON.play;
    }
    setText(el, '.aa-bar-name', M.whose(e.rec));
    setText(el, '.aa-bar-count', all.i + 1 + ' of ' + all.list.length);
    setText(el, '.aa-bar-time', M.timeText(e.at, e.total, e.limit));
  }

  return { open: open, close: close, paint: paint };
})();

window.AssignAudioBar = AssignAudioBar; // bridge until the classic files that read it import it
