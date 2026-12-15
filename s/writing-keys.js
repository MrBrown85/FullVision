// @ts-check
/* writing-keys.js — the Write Your Work page's keys and pastes (W4; s/writing.js).

   - Typing stops at 60,000 characters (the count, near the limit, is exact).
   - A paste from Google Docs, Word or a web page keeps what decision 2 allows and drops the rest, in the
     browser, before it lands (WritingEdit.pasted); one that would pass 60,000 is refused with a plain sentence.
   - ⌘/Ctrl B, I and U, as in every editor. Tab and Shift-Tab indent a list item or move between table cells;
     elsewhere Tab moves on, as everywhere. Enter in a table cell does nothing (a cell is one line). */
export const WritingKeys = (function () {
  'use strict';
  var M = window.WritingModel;
  var E = window.WritingEdit;

  /** The page's own keys and pastes. @param {any} el @param {{writing: function, changed: function, say: function, tool: function}} h */
  function listen(el, h) {
    el.addEventListener('input', function () {
      if (h.writing()) h.changed(h.writing());
    });
    el.addEventListener('beforeinput', function (/** @type {any} */ e) {
      if (!/^insert/.test(e.inputType || '') || e.inputType === 'insertFromPaste') return;
      if (E.roughCount(el) < M.LIMITS.chars - 200) return;
      // Near the limit: the exact count. Past 60,000, typing stops.
      if (M.charCount(E.read(el)) + 1 > M.LIMITS.chars) {
        e.preventDefault();
        h.say('That’s as long as your writing can be: 60,000 characters.');
      }
    });
    el.addEventListener('paste', function (/** @type {any} */ e) {
      e.preventDefault();
      var w = h.writing();
      if (!w) return;
      var doc = E.pasted(e.clipboardData);
      var room = M.LIMITS.chars - M.charCount(E.read(el));
      if (M.charCount(/** @type {any} */ (doc)) > room) {
        return h.say(
          'That’s too long to paste here. There is room for ' +
            Math.max(0, room).toLocaleString('en-CA') +
            ' more characters.',
        );
      }
      w.doc = E.insert(el, doc);
      h.changed(w);
    });
    el.addEventListener('keydown', function (/** @type {any} */ e) {
      var w = h.writing();
      if (!w) return;
      var k = (e.key || '').toLowerCase();
      if (window.WritingMarkEdit && window.WritingMarkEdit.key(e, el)) return; // Superscript, Subscript, Highlight
      if ((e.metaKey || e.ctrlKey) && !e.altKey && (k === 'b' || k === 'i' || k === 'u')) {
        e.preventDefault();
        return h.tool(k);
      }
      if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        var doc = E.tab(el, e.shiftKey);
        if (!doc) return; // Tab outside a list or table moves on, as everywhere
        e.preventDefault();
        w.doc = doc;
        h.changed(w);
      }
      // A table cell is one line: Enter in it does nothing.
      if (e.key === 'Enter' && E.kindAt(el) === 'table') e.preventDefault();
    });
  }

  return { listen: listen };
})();

window.WritingKeys = WritingKeys; // bridge until the classic files that read it import it
