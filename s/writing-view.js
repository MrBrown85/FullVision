// @ts-check
/* writing-view.js — what the Write Your Work editor draws (W4; s/writing.js): the nav bar with ‹, the piece and
   a quiet Saved; one toolbar (Bold, Italic, Underline | Heading, Smaller Heading | Bulleted List, Numbered List |
   Table); the question when another device saved first; the count from 55,000 characters; and the place the page
   goes (s/writing.js keeps the page itself, across paints). Every text is escaped. */
import { esc } from '../shared/html.js';

export const WritingView = (function () {
  'use strict';
  var M = window.WritingModel;
  var SHOW_COUNT = 55000;

  var TOOLS = [
    ['b', 'Bold', '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>'],
    ['i', 'Italic', '<path d="M10 5h8M6 19h8M14 5l-4 14"/>'],
    ['u', 'Underline', '<path d="M7 4v7a5 5 0 0 0 10 0V4M5 20h14"/>'],
    null,
    ['h1', 'Heading', '<path d="M5 5v14M15 5v14M5 12h10"/><path d="M19 10l2-1v10"/>'],
    [
      'h2',
      'Smaller Heading',
      '<path d="M6 7v10M14 7v10M6 12h8"/><path d="M17.5 12.5a1.8 1.8 0 1 1 3 1.5L17.5 17h3.5"/>',
    ],
    null,
    [
      'ul',
      'Bulleted List',
      '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    ],
    [
      'ol',
      'Numbered List',
      '<path d="M10 6h10M10 12h10M10 18h10M4 5l1.5-1v5M3.5 14.5a1.5 1.5 0 1 1 2.3 1.3L3.5 19H6"/>',
    ],
    null,
    [
      'table',
      'Table',
      '<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M3.5 10h17M3.5 14.5h17M12 5v14"/>',
    ],
  ];

  /** @param {any} w */
  function statusWords(w) {
    return w.status === 'saving'
      ? 'Saving…'
      : w.status === 'unsaved'
        ? 'Not Saved'
        : w.status === 'saved'
          ? 'Saved'
          : '';
  }

  /** @param {any} paths */
  function icon(paths) {
    return (
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      paths +
      '</svg>'
    );
  }

  function toolsHtml() {
    var X = window.WritingSymbols; // Highlight, Superscript, Subscript and Symbols, with writingMarks on
    var bar =
      '<div class="sp-wr-tools" role="toolbar" aria-label="Formatting">' +
      TOOLS.map(function (t, n) {
        if (!t) return '<span class="sp-wr-gap" aria-hidden="true"></span>' + (X && n === 6 ? X.toolsHtml() : '');
        var mark = t[0] === 'b' || t[0] === 'i' || t[0] === 'u';
        return (
          '<button type="button" class="sp-wr-tool" data-act="writing-tool" data-tool="' +
          t[0] +
          '" aria-label="' +
          t[1] +
          '" title="' +
          t[1] +
          '"' +
          (mark ? ' aria-pressed="false"' : '') +
          '>' +
          icon(t[2]) +
          '</button>'
        );
      }).join('') +
      '</div>';
    return X ? X.withPanels(bar) : bar;
  }

  /** @param {any} w */
  function askHtml(w) {
    if (!w.other) return '';
    return (
      '<div class="sp-wr-ask" role="alertdialog" aria-modal="false" aria-labelledby="sp-wr-ask-title">' +
      '<h2 class="sp-wr-ask-title" id="sp-wr-ask-title" tabindex="-1">This Was Changed on Another Device</h2>' +
      '<p class="sp-wr-ask-words">Keep what is on this screen, or use what you wrote on the other device?</p>' +
      '<div class="sp-wr-ask-btns"><button type="button" class="sp-btn sp-btn-primary" data-act="writing-keep">Keep This One</button>' +
      '<button type="button" class="sp-btn sp-btn-tint" data-act="writing-other">Use the Other One</button></div></div>'
    );
  }

  /** Revising: the teacher's comments on the writing returned, each with the words it was on. @param {any} w */
  function commentsHtml(w) {
    var list = (w.revision && w.comments) || [];
    if (!list.length) return '';
    return (
      '<section class="sp-wr-tc" aria-labelledby="sp-wr-tc-title"><h2 class="sp-wr-tc-title" id="sp-wr-tc-title">Your Teacher’s Comments</h2><ol class="sp-wr-tc-list">' +
      list
        .map(function (/** @type {any} */ c) {
          return (
            '<li class="sp-wr-c"><span class="sp-wr-c-num" aria-hidden="true">' +
            c.n +
            '</span><span class="sp-wr-c-text">' +
            (c.quote ? '<q class="sp-wr-tc-quote">' + esc(c.quote) + '</q>' : '') +
            esc(c.text) +
            '</span></li>'
          );
        })
        .join('') +
      '</ol></section>'
    );
  }

  /** @param {any} w */
  function countWords(w) {
    var n = M.charCount(w.doc);
    return n >= SHOW_COUNT ? n.toLocaleString('en-CA') + ' of ' + M.LIMITS.chars.toLocaleString('en-CA') : '';
  }

  /** @param {any} state */
  function renderWriting(state) {
    var w = state.writing;
    if (!w)
      return '<main class="sp-main sp-main-center"><p class="sp-lead" role="status">Opening your page…</p></main>';
    return (
      '<main class="sp-main sp-wr">' +
      '<header class="sp-wr-head"><button type="button" class="sp-head-icon" data-act="writing-back" aria-label="Back">' +
      icon('<path d="M15 5l-7 7 7 7"/>') +
      '</button><h1 class="sp-wr-title" id="sp-wr-title" tabindex="-1">' +
      esc(w.title) +
      '</h1><span class="sp-wr-status" role="status">' +
      statusWords(w) +
      '</span><button type="button" class="sp-btn sp-btn-primary sp-wr-done" data-act="writing-back">' +
      icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>') +
      'Done</button></header>' +
      toolsHtml() +
      askHtml(w) +
      commentsHtml(w) +
      '<p class="sp-wr-msg" role="alert">' +
      esc(w.message) +
      '</p>' +
      '<p class="sp-wr-count" aria-live="polite">' +
      countWords(w) +
      '</p>' +
      (w.status === 'opening'
        ? '<p class="sp-lead sp-wr-opening" role="status">Opening your writing…</p>'
        : '<div class="sp-wr-page"><div class="sp-wr-slot"></div></div>') +
      (state.demo ? '<p class="sp-fine">This is Demo Mode. Nothing is sent anywhere.</p>' : '') +
      '</main>'
    );
  }

  return {
    render: renderWriting,
    statusWords: statusWords,
    countWords: countWords,
    SHOW_COUNT: SHOW_COUNT,
    icon: icon,
  };
})();

window.WritingView = WritingView; // bridge until the classic files that read it import it
