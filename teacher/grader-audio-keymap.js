// @ts-check
/* grader-audio-keymap.js — which key does what while the grader shows a recording (A5). Pure: a key event's
   facts in, an action name out, so the choice is unit tested and the controller only acts on it.

   The grader already uses 1–4 and + / − on a rubric card, ↑ ↓ between cards, ← → between students, M for Mark Up,
   H for its Hand, ⌘/Ctrl+Enter for Return and Next, and Escape; none is taken here. Where the board's key is one
   of those, the nearest free key stands in and the "?" popover lists the keys as built:
   board's 1–3 (a part) → Shift+1 … Shift+9; board's ← → (10 seconds) → , and . */
export const GraderAudioKeymap = (function () {
  'use strict';

  /** What the "?" popover lists: the keys, then what they do. */
  var LIST = [
    { keys: ['Space'], does: 'Play / Pause' },
    { keys: [','], and: ['.'], does: 'Back / Forward 10 Seconds' },
    { keys: ['C'], does: 'Comment Here' },
    { keys: ['L'], does: 'Loop From Here, To Here, Off' },
    { keys: ['['], and: [']'], does: 'Slower / Faster' },
    { keys: ['Shift', '1'], and: ['9'], does: 'Jump to Part' },
    { keys: ['?'], does: 'Show These Keys' },
  ];

  /** @typedef {{ key:string, code?:string, shiftKey?:boolean, metaKey?:boolean, ctrlKey?:boolean, altKey?:boolean,
        inField?:boolean, onButton?:boolean, pickerOpen?:boolean }} KeyFacts */

  /** The action for a key, or null when the grader's own keys (or the browser's) keep it. @param {KeyFacts} k */
  function actionFor(k) {
    if (k.metaKey || k.ctrlKey || k.altKey || k.inField) return null;
    if (k.pickerOpen) return k.key === 'Escape' ? 'close-picker' : null;
    var key = String(k.key || '');
    if (key === ' ' || k.code === 'Space') return k.onButton ? null : 'play';
    if (k.shiftKey && /^Digit[1-9]$/.test(String(k.code || ''))) return 'part:' + String(k.code).slice(5);
    if (key === '?') return 'keys';
    if (k.shiftKey) return null;
    var lower = key.toLowerCase();
    if (lower === 'c') return 'comment';
    if (lower === 'l') return 'loop';
    if (key === '[') return 'slower';
    if (key === ']') return 'faster';
    if (key === ',') return 'back';
    if (key === '.') return 'forward';
    return null;
  }

  /** The next loop state for L: nothing set → start here → end here (looping) → off.
      @param {{ a:number|null, b:number|null }} loop @param {number} now */
  function nextLoop(loop, now) {
    if (loop.a == null) return { a: now, b: null };
    if (loop.b == null) return now > loop.a + 500 ? { a: loop.a, b: now } : { a: now, b: null };
    return { a: null, b: null };
  }

  return { LIST: LIST, actionFor: actionFor, nextLoop: nextLoop };
})();

window.GraderAudioKeymap = GraderAudioKeymap; // bridge until the classic files that read it import it
