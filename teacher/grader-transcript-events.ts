// @ts-check
/* grader-transcript-events.js — what a click, a key or a selection does in the transcript panel (A10b). One
   set of listeners per panel; each does nothing unless that panel's recording is the one open. A line plays
   from its time; a pin goes to its comment's time; Comment on These Words moves the playhead to the line and
   opens A5's own comment there (GraderAudioEvents.act('comment')): there is no second comment flow. */
import type { AudioSession } from './grader-audio-model.ts';
export const GraderTranscriptEvents = (function () {
  'use strict';
  var G = window.GraderAudio;
  var docBound = false;

  /**
   *@returns the open recording whose panel this is
   */
  function open(box: Element): AudioSession | null {
    var s = G.state();
    return s && s.tr && s.tr.box === box ? s : null;
  }

  function goTo(s: AudioSession, ms: number, play: boolean) {
    s.resumed = null;
    window.GraderAudioPlay.paintResumed(s);
    s.player.previewing = null;
    s.player.seek(ms);
    if (play) s.player.play();
    window.GraderAudioPlay.paintTransport(s);
  }

  function pickLine(s: AudioSession, i: number) {
    s.tr.picked = i;
    window.GraderTranscript.paintPicked(s);
  }

  /** The line holding the start of the teacher's selection, or -1.*/
  function selectedLine(box: Element) {
    var sel = window.getSelection && window.getSelection();
    if (!sel || sel.isCollapsed || !sel.anchorNode) return -1;
    var node = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
    var line = node && (node as Element).closest && (node as Element).closest('.gra-tr-line');
    return line && box.contains(line) ? Number((line as HTMLElement).dataset.i) : -1;
  }

  function onLine(s: AudioSession, el: HTMLElement) {
    var i = Number(el.dataset.i);
    pickLine(s, i);
    if (selectedLine(s.tr.box!) >= 0) return; // words were selected: the click only ends the drag
    goTo(s, Number(el.dataset.at), true);
  }

  function commentWords(s: AudioSession) {
    var line = s.tr.flat[s.tr.picked];
    if (!line) return;
    goTo(s, line.at, false);
    window.GraderAudioEvents.act('comment');
  }

  function onClick(e: Event) {
    var box = e.currentTarget as HTMLElement;
    var s = open(box);
    var t = (e.target && (e.target as HTMLElement).closest ? e.target : null) as HTMLElement | null;
    var el = t && (t.closest('[data-tr]') as HTMLElement | null);
    if (!s || !el) return;
    var what = el.dataset.tr;
    var T = window.GraderTranscript;
    if (what === 'toggle') T.setOpen(s);
    else if (what === 'make') T.start(s);
    else if (what === 'stop') T.stop();
    else if (what === 'pick') {
      s.tr.pick = el.dataset.which!;
      s.tr.picked = -1;
      T.draw(s);
    } else if (what === 'pin') goTo(s, Number(el.dataset.at), true);
    else if (what === 'comment-words') {
      // The grader's own click-away would close the picker this opens.
      e.stopPropagation();
      commentWords(s);
    } else if (what === 'line') onLine(s, el);
  }

  function onKey(e: KeyboardEvent) {
    var box = e.currentTarget as HTMLElement;
    var t = e.target as HTMLElement;
    var s = open(box);
    if (!s || e.key !== 'Enter' || !t.classList || !t.classList.contains('gra-tr-line')) return;
    e.preventDefault();
    onLine(s, t);
  }

  function onChange(e: Event) {
    var t = e.target as HTMLInputElement;
    var s = open(e.currentTarget as Element);
    if (s && t.matches && t.matches('[data-tr-lang]')) window.GraderTranscript.setLang(s, t.value);
  }

  /** The panel's own scroll: the lit line stops following for a moment.*/
  function onScroll(e: Event) {
    var s = open(e.currentTarget as Element);
    if (s) s.tr.scrolledAt = Date.now();
  }

  /** Words selected in a line make Comment on These Words ready. */
  function onSelect() {
    var s = G.state();
    if (!s || !s.tr || !s.tr.box || !s.tr.box.isConnected) return;
    var i = selectedLine(s.tr.box);
    if (i >= 0) pickLine(s, i);
  }

  function bind(box: HTMLElement) {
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
