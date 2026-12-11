// @ts-check
/* grader-transcript-events.js — what a click, a key or a selection does in the transcript panel (A10b). One
   set of listeners per panel; each does nothing unless that panel's recording is the one open. A line plays
   from its time; a pin goes to its comment's time; Comment on These Words moves the playhead to the line and
   opens A5's own comment there (GraderAudioEvents.act('comment')): there is no second comment flow. */
export const GraderTranscriptEvents = (function () {
  'use strict';
  var G = window.GraderAudio;
  var docBound = false;

  /** @param {Element} box @returns {any} the open recording whose panel this is */
  function open(box) {
    var s = G.state();
    return s && s.tr && s.tr.box === box ? s : null;
  }

  /** @param {any} s @param {number} ms @param {boolean} [play] */
  function goTo(s, ms, play) {
    s.resumed = null;
    window.GraderAudioPlay.paintResumed(s);
    s.player.previewing = null;
    s.player.seek(ms);
    if (play) s.player.play();
    window.GraderAudioPlay.paintTransport(s);
  }

  /** @param {any} s @param {number} i */
  function pickLine(s, i) {
    s.tr.picked = i;
    window.GraderTranscript.paintPicked(s);
  }

  /** The line holding the start of the teacher's selection, or -1. @param {Element} box */
  function selectedLine(box) {
    var sel = window.getSelection && window.getSelection();
    if (!sel || sel.isCollapsed || !sel.anchorNode) return -1;
    var node = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
    var line = node && /** @type {Element} */ (node).closest && /** @type {Element} */ (node).closest('.gra-tr-line');
    return line && box.contains(line) ? Number(/** @type {HTMLElement} */ (line).dataset.i) : -1;
  }

  /** @param {any} s @param {HTMLElement} el */
  function onLine(s, el) {
    var i = Number(el.dataset.i);
    pickLine(s, i);
    if (selectedLine(s.tr.box) >= 0) return; // words were selected: the click only ends the drag
    goTo(s, Number(el.dataset.at), true);
  }

  /** @param {any} s */
  function commentWords(s) {
    var line = s.tr.flat[s.tr.picked];
    if (!line) return;
    goTo(s, line.at, false);
    window.GraderAudioEvents.act('comment');
  }

  /** @param {Event} e */
  function onClick(e) {
    var box = /** @type {HTMLElement} */ (e.currentTarget);
    var s = open(box);
    var t = /** @type {HTMLElement | null} */ (e.target && /** @type {any} */ (e.target).closest ? e.target : null);
    var el = t && /** @type {HTMLElement | null} */ (t.closest('[data-tr]'));
    if (!s || !el) return;
    var what = el.dataset.tr;
    var T = window.GraderTranscript;
    if (what === 'toggle') T.setOpen(s);
    else if (what === 'make') T.start(s);
    else if (what === 'stop') T.stop();
    else if (what === 'pick') {
      s.tr.pick = el.dataset.which;
      s.tr.picked = -1;
      T.draw(s);
    } else if (what === 'pin') goTo(s, Number(el.dataset.at), true);
    else if (what === 'comment-words') {
      // The grader's own click-away would close the picker this opens.
      e.stopPropagation();
      commentWords(s);
    } else if (what === 'line') onLine(s, el);
  }

  /** @param {KeyboardEvent} e */
  function onKey(e) {
    var box = /** @type {HTMLElement} */ (e.currentTarget);
    var t = /** @type {HTMLElement} */ (e.target);
    var s = open(box);
    if (!s || e.key !== 'Enter' || !t.classList || !t.classList.contains('gra-tr-line')) return;
    e.preventDefault();
    onLine(s, t);
  }

  /** @param {Event} e */
  function onChange(e) {
    var t = /** @type {HTMLSelectElement} */ (e.target);
    var s = open(/** @type {Element} */ (e.currentTarget));
    if (s && t.matches && t.matches('[data-tr-lang]')) window.GraderTranscript.setLang(s, t.value);
  }

  /** The panel's own scroll: the lit line stops following for a moment. @param {Event} e */
  function onScroll(e) {
    var s = open(/** @type {Element} */ (e.currentTarget));
    if (s) s.tr.scrolledAt = Date.now();
  }

  /** Words selected in a line make Comment on These Words ready. */
  function onSelect() {
    var s = G.state();
    if (!s || !s.tr || !s.tr.box || !s.tr.box.isConnected) return;
    var i = selectedLine(s.tr.box);
    if (i >= 0) pickLine(s, i);
  }

  /** @param {HTMLElement} box */
  function bind(box) {
    box.addEventListener('click', onClick);
    box.addEventListener('keydown', onKey);
    box.addEventListener('change', onChange);
    box.addEventListener('wheel', onScroll, { passive: true });
    box.addEventListener('touchmove', onScroll, { passive: true });
    if (docBound) return;
    docBound = true;
    document.addEventListener('selectionchange', onSelect);
  }

  return { bind: bind };
})();

window.GraderTranscriptEvents = GraderTranscriptEvents; // bridge until the classic files that read it import it
