// @ts-check
/* send-word-from.ts — the small helpers the Word file's cards share: how to copy every word on this device, whether
   it is a finger or a mouse, and the icons. The Where Is Your Work? sheet that once lived here is gone (Colin,
   Dec 19 2026: "students just want to upload their work… fewest clicks possible"). */
export const SendWordFrom = (function () {
  'use strict';
  function icon(paths: string, size?: number) {
    const n = String(size || 18);
    return (
      '<svg viewBox="0 0 24 24" width="' +
      n +
      '" height="' +
      n +
      '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      paths +
      '</svg>'
    );
  }

  /** A phone or tablet (a finger, not a mouse): the steps say press and tap. */
  function touch() {
    try {
      return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    } catch (e) {
      return false;
    }
  }
  /** How to copy every word, on this device. */
  function copySteps() {
    return touch()
      ? 'Press and hold the words, tap Select All, then Copy. Return here and choose Paste Here.'
      : 'Select all the words (Ctrl+A, or ⌘A on a Mac), then copy them (Ctrl+C or ⌘C). Return here and choose Paste Here.';
  }

  return { touch: touch, copySteps: copySteps, icon: icon };
})();

window.SendWordFrom = SendWordFrom; // bridge until the classic files that read it import it
