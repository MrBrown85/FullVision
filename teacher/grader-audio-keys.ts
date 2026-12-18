// @ts-check
/* grader-audio-keys.js — the keys while the grader shows a recording (A5). One listener on the document, in the
   capture phase so Space plays the recording before the Hand's Space (teacher/grader-pan.js) can claim it. What
   each key does is GraderAudioKeymap's (it never takes a key the grader already uses); a key it does not know goes on
   to the grader as it always did. Nothing happens while the focus is in a field. */
import type { AudioSession } from './grader-audio-model.ts';
export const GraderAudioKeys = (function () {
  'use strict';
  var on = false;

  function inField(t: HTMLElement) {
    return !!t && !!t.closest && !!t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
  }

  function onKey(e: KeyboardEvent) {
    var G = window.GraderAudio;
    var s = G && G.state();
    if (!s || !s.root.isConnected || e.defaultPrevented) return;
    var t = e.target as HTMLElement;
    if (e.key === 'Escape' && s.root.closest('.grader-work')!.querySelector('.gra-keys')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return window.GraderAudioEvents.act('keys');
    }
    var picker = s.root.querySelector<HTMLElement>('[data-gra-picker]');
    var action = window.GraderAudioKeymap.actionFor({
      key: e.key,
      code: e.code,
      shiftKey: e.shiftKey,
      metaKey: e.metaKey,
      ctrlKey: e.ctrlKey,
      altKey: e.altKey,
      inField: inField(t),
      onButton: !!t && !!t.closest && !!t.closest('button, a, [role="menuitem"], [role="separator"]'),
      pickerOpen: !!picker && !picker.hidden,
    });
    if (!action && picker && !picker.hidden) return pickerKey(e, picker);
    if (!action || document.querySelector('.confirm-overlay, #rubric-modal')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    run(s, action);
  }

  /**
   * ↑ ↓ move through the picker's rows.
   **/
  function pickerKey(e: KeyboardEvent, picker: HTMLElement) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    var rows = Array.prototype.slice.call(picker.querySelectorAll('.gra-pick'));
    var i = rows.indexOf(document.activeElement);
    var to = rows[(i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length];
    e.preventDefault();
    e.stopPropagation();
    if (to) to.focus();
  }

  function run(s: AudioSession, action: string) {
    var E = window.GraderAudioEvents;
    var rates = window.GraderAudioModel;
    if (action.indexOf('part:') === 0) return E.goPartNumber(s, Number(action.slice(5)));
    if (action === 'slower' || action === 'faster')
      return E.act('rate', rates.stepRate(window.GraderAudio.prefs().rate, action === 'faster' ? 1 : -1));
    E.act(action);
  }

  function install() {
    if (on) return;
    on = true;
    document.addEventListener('keydown', onKey, true);
  }

  install();
  return { install: install };
})();
