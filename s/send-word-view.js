// @ts-check
/* send-word-view.js — what Check and Send draws for a chosen file that is not a photo
   (docs/plans/word-files-plan.md; the audio board's artboards 63 to 65). s/send-word.js keeps the state.

   - readingHtml: the Word file being read, a card with its name (artboard 63).
   - cantHtml: a file that can't become writing, with its name, what it is, the steps and Choose Another
     File (artboard 65).
   - checkHtml: Check Your Writing (artboard 64): what came across and what was left out, the writing on its
     sheet, Edit, and the send button naming what goes.
   - refusal: the sentence for a photo or PDF PhotoShrink refused (moved from send.js, unchanged).
   Every text is escaped. */
window.SendWordView = (function () {
  'use strict';
  var EDIT_ICON = '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>';
  var TICK = '<path d="M5 12l5 5L20 7"/>';
  var PICTURE =
    '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>';
  var DASH = '<path d="M5 12h14"/>';

  /** @param {string} s */
  function esc(s) {
    return window.WritingHtml.esc(s);
  }
  /** @param {string} paths @param {number} [size] */
  function icon(paths, size) {
    var n = String(size || 18);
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
  /** @param {number} n @param {string} one @param {string} many */
  function count(n, one, many) {
    return n.toLocaleString('en-CA') + ' ' + (n === 1 ? one : many);
  }

  /** While a file is being made ready: the Word file's card, or the photos' line. @param {any} send */
  function busyHtml(send) {
    if (send.reading) {
      return (
        '<section class="sp-wd-file" role="status"><span class="sp-wd-badge" aria-hidden="true">W</span>' +
        '<span class="sp-wd-file-words"><span class="sp-wd-file-name">' +
        esc(send.reading) +
        '</span><span class="sp-wd-file-what">Turning it into writing on this device…</span></span></section>'
      );
    }
    return send.busy ? '<p class="sp-send-msg" role="status">Getting your photos ready…</p>' : '';
  }

  var CANT = {
    pages: ['P', 'A Pages File', 'In Pages, tap ⋯, then Export, then Word. Then choose it here.'],
    old_doc: [
      'DOC',
      'An Older Word File',
      'Open it in Word and save it as a Word Document (.docx). Then choose it here.',
    ],
    macros: ['W', 'A Word File With Macros', 'Save it as a Word Document (.docx), then choose it here.'],
    locked: ['W', 'A Word File With a Password', 'Save a copy without a password, then choose it here.'],
    too_long: [
      'W',
      'Longer Than 60,000 Characters',
      'Writing can be up to 60,000 characters. Save the part you need as its own file, or save it as a PDF.',
    ],
    no_words: ['W', 'No Words in This File', 'Save it as a PDF, then choose the PDF.'],
    too_big: ['W', 'Bigger Than 20 MB', 'Save it as a PDF, then choose the PDF.'],
    no_reader: ['W', 'Couldn’t Open It', 'Check your internet, then try again.'],
  };
  var NOT_WORD = ['W', 'Not a Word Document', 'That file couldn’t be used. Try another file.'];

  /** A file that can't become writing. @param {any} send @param {string} accept @param {function} pick */
  function cantHtml(send, accept, pick) {
    var c = send.wordCant;
    if (!c) return '';
    var says = CANT[/** @type {keyof typeof CANT} */ (c.reason)] || NOT_WORD;
    return (
      '<section class="sp-wd-cant" role="alert" tabindex="-1"><div class="sp-wd-file">' +
      '<span class="sp-wd-badge sp-wd-badge-cant" aria-hidden="true">' +
      esc(says[0]) +
      '</span><span class="sp-wd-file-words"><span class="sp-wd-file-name">' +
      esc(c.name) +
      '</span><span class="sp-wd-file-what sp-wd-cant-what">' +
      esc(says[1]) +
      '</span></span></div><p class="sp-wd-cant-how">' +
      esc(says[2]) +
      '</p>' +
      pick('Choose Another File', 'sp-btn-tint sp-wd-again', accept, { multiple: true }) +
      '</section>'
    );
  }

  /** What came across and what was left out. @param {any} word */
  function said(word) {
    var found = word.pages.length;
    return [
      [TICK, 'sp-wd-ok', count(word.words, 'word', 'words') + ' came across.'],
      found ? [PICTURE, 'sp-wd-info', count(found, 'picture goes', 'pictures go') + ' along as photos.'] : null,
      word.left ? [DASH, '', count(word.left, 'picture was', 'pictures were') + ' left out.'] : null,
      [DASH, '', 'Fonts and colours were left out.'],
      word.tracked ? [DASH, '', 'Tracked changes are shown as accepted.'] : null,
      word.comments ? [DASH, '', 'Word comments were left out.'] : null,
      word.replaces ? [DASH, '', 'This takes the place of the writing you started.'] : null,
    ]
      .filter(Boolean)
      .map(function (l) {
        var x = /** @type {string[]} */ (l);
        return '<li><span class="sp-wd-mark ' + x[1] + '">' + icon(x[0], 16) + '</span>' + esc(x[2]) + '</li>';
      })
      .join('');
  }

  /** Check Your Writing. @param {any} send @param {{late: boolean, head: function}} at */
  function checkHtml(send, at) {
    var word = send.word;
    var n = send.pages.length + word.pages.length;
    var label = at.late ? 'Send Late' : n ? 'Send My Writing and ' + count(n, 'Photo', 'Photos') : 'Send My Writing';
    var off = word.saving ? ' disabled' : '';
    return (
      at.head('Check Your Writing', 'From ' + word.name) +
      '<ul class="sp-wd-said">' +
      said(word) +
      '</ul><div class="sp-wr-sheet sp-wd-sheet" role="article" aria-label="Your writing from the Word file">' +
      window.WritingHtml.toHTML(word.doc) +
      '</div>' +
      (word.message ? '<p class="sp-send-msg sp-msg sp-wd-msg" role="alert">' + esc(word.message) + '</p>' : '') +
      '<div class="sp-send-foot sp-wd-foot"><button type="button" class="sp-btn sp-btn-line sp-wd-edit" data-act="word-edit"' +
      off +
      '>' +
      icon(EDIT_ICON) +
      '<span>Edit</span></button><button type="button" class="sp-btn sp-btn-primary sp-btn-big sp-wd-go" data-act="word-send"' +
      off +
      '>' +
      esc(word.saving ? 'Keeping Your Writing…' : label) +
      '</button></div>'
    );
  }

  /** What a refused photo or PDF says. "Save it as a PDF first" is the plan's; the rest are the build's.
      @param {any} res PhotoShrink's refusal @param {{pdf: number, max: number}} at the PDF and send page limits */
  function refusal(res, at) {
    // PhotoShrink.REASONS' values, named here so the words do not wait on the file.
    var R = {
      OFFICE: 'office',
      NO_DECODER: 'no_decoder',
      UNREADABLE: 'unreadable',
      TOO_MANY_PAGES: 'too_many_pages',
      PDF_TOO_LARGE: 'pdf_too_large',
    };
    if (res.reason === R.OFFICE) return 'Save it as a PDF first, then choose the PDF.';
    if (res.kind === 'pdf' && res.reason === R.UNREADABLE && res.locked) {
      return 'This PDF has a password. Save a copy without one, then choose it here.';
    }
    if (res.kind === 'pdf' && res.reason === R.NO_DECODER) {
      return 'That PDF couldn’t be opened. Check your internet and try again.';
    }
    // A PDF over its own limit (20 pages, ruling 18), when more than that would still fit in the send.
    if (res.reason === R.TOO_MANY_PAGES && res.kind === 'pdf' && res.limit === at.pdf) {
      return 'A PDF can have ' + at.pdf + ' pages at most.';
    }
    if (res.kind === 'heic' && res.reason === R.NO_DECODER) return 'Take the photo here, or save it as a JPEG first.';
    if (res.reason === R.TOO_MANY_PAGES) return 'You can send ' + at.max + ' pages at most.';
    if (res.reason === R.PDF_TOO_LARGE) return 'That PDF is too big to send. It can be 20 MB at most.';
    return 'That file couldn’t be used. Try another photo.';
  }

  return { busyHtml: busyHtml, cantHtml: cantHtml, checkHtml: checkHtml, refusal: refusal };
})();
