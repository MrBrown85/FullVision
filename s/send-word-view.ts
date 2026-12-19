// @ts-check
/* send-word-view.js — what Check and Send draws for a Word file (docs/plans/word-files-plan.md; the board's row
   "Word Files Become Writing", artboards 63 to 67, as Colin approved them after the student review of Dec 1 2026).
   s/send-word.js keeps the state; every text is escaped.

   - hintHtml (63): the line under the ways in; helpHtml: the Help button in the header.
   - busyHtml (63): the Word file being opened: "Opening <file>", "On this phone. It isn't sent yet."
   - extrasHtml: a file that can't become writing (65), with Paste It Here first and Choose Another File; the
     sheet that gets work out of Google Docs, Word or Pages (66); and Replace Your Writing? (67).
   - checkHtml (64): Check Your Writing, Saved in its header; only what needs doing shows (an equation, a picture
     or highlighting left out, in an amber row above, with Send a PDF); everything else folds into one line, always
     "All 612 words came across. What Changed".
   - refusal: the sentence for a photo or PDF PhotoShrink refused (moved from send.js, unchanged). */
import { esc } from '../shared/html.ts';

/** What PhotoShrink says of a file it refused (the fields the words read). */
interface WordRefusal {
  reason?: string;
  kind?: string;
  locked?: boolean;
  limit?: number;
}

export const SendWordView = (function () {
  'use strict';
  var EDIT_ICON = '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>';
  var TICK = '<path d="M5 12l5 5L20 7"/>';
  var WARN =
    '<path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>';
  var ASK =
    '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 .5c0 1.5-2.5 2-2.5 3.5"/><path d="M12 17h.01"/>';
  var COPY =
    '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>';
  var X = '<path d="M18 6L6 18"/><path d="M6 6l12 12"/>';
  var DOC =
    '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>';
  var SWAP =
    '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>';
  var LOCK = '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>';

  const icon = window.SendWordFrom.icon;
  /** A PDF chosen inside the Word flow (Send a PDF, Choose a PDF Instead): it stands in for the Word file, so its
      pages are the Word file's (`from: 'word'`, s/send-ways.js) and go where Text Editor is ticked, Files or not.
      @param html a file chooser button */
  function wordPdf(html: string) {
    return html.replace('<input ', '<input data-from="word" ');
  }
  function count(n: number, one: string, many: string) {
    return n.toLocaleString('en-CA') + ' ' + (n === 1 ? one : many);
  }

  /** The line under the ways in. The It's in Google Docs and It's in Word buttons are gone: one Help button in the
      header (helpHtml) opens the sheet.*/
  function hintHtml(words: string) {
    return words ? '<p class="sp-send-hint">' + esc(words) + '</p>' : '';
  }

  /** The circled question mark at the top right of Check and Hand In, where a Word file is taken: opens "Where Is
      Your Work?" (s/send-word-from.js).*/
  function helpHtml(word: boolean) {
    return word
      ? '<button type="button" class="sp-head-icon sp-wd-help" data-act="word-help" aria-label="Help">' +
          icon(ASK, 24) +
          '</button>'
      : '';
  }

  /** While a file is being made ready: the Word file's card, or the photos' line.*/
  function busyHtml(send: StudentSendJob) {
    if (send.reading) {
      return (
        '<section class="sp-wd-file" role="status"><span class="sp-wd-badge" aria-hidden="true">W</span>' +
        '<span class="sp-wd-file-words"><span class="sp-wd-file-name">Opening ' +
        esc(send.reading) +
        '</span><span class="sp-wd-file-what">On this phone. It isn’t sent yet.</span></span></section>'
      );
    }
    return send.busy ? '<p class="sp-send-msg" role="status">Getting your photos ready…</p>' : '';
  }

  /* Each kind of file that can't become writing (65): its icon, what it is, and where to open it to copy. */
  var CANT = {
    pages: [DOC, 'A Pages File', 'Open it in Pages.'],
    old_doc: [DOC, 'An Older Word File', 'Open it in Word.'],
    locked: [LOCK, 'This File Is Locked', 'Your school or a password locked it. Open it, then'],
    macros: [DOC, 'A Word File With Macros', 'Open it in Word.'],
    too_long: [
      DOC,
      'Longer Than 60,000 Characters',
      'That is about 10,000 words. Copy just the part your teacher asked for, or send the whole thing as a PDF.',
    ],
    no_words: [DOC, 'No Words in This File', 'Send it as a PDF instead.'],
    too_big: [DOC, 'Bigger Than 20 MB', 'Open it.'],
    no_reader: [DOC, 'Couldn’t Open It', 'Check your internet and try again, or open it.'],
  };
  var NOT_WORD = [DOC, 'Not a Word Document', 'Open it.'];

  /** The steps after a card's opening line (65): none for a file too long or with no words; for a locked file
      the copy steps alone, in the same sentence ("Open it, then press and hold…"), as the artboard has them.
     */
  function cantSteps(reason: string) {
    if (reason === 'too_long' || reason === 'no_words') return '';
    if (reason !== 'locked') return ' ' + window.SendWordFrom.copySteps();
    return window.SendWordFrom.touch()
      ? ' press and hold the words, tap Select All, then Copy.'
      : ' select all the words (Ctrl+A, or ⌘A on a Mac), then copy them (Ctrl+C or ⌘C).';
  }

  /** A file that can't become writing (65): Paste It Here first, then Choose Another File (or, for one too
      long, Choose a PDF Instead).*/
  function cantHtml(send: StudentSendJob, accept: string, pick: Function) {
    const c = send.wordCant;
    if (!c) return '';
    var says = CANT[c.reason as keyof typeof CANT] || NOT_WORD;
    var copy = cantSteps(c.reason);
    // A Pages or .doc file kept for the teacher, sent as it is (s/send-kept.js; behind keepFile, else null).
    var kept = window.SendKept ? window.SendKept.card(send, c.reason, window.SendWordFrom.copySteps()) : null;
    const another = pick('Choose Another File', 'sp-btn-tint sp-wd-again', accept, { multiple: true });
    // A PowerPoint, Excel, Keynote or Numbers file (2026121901): handed in as it is, never writing, so no Paste It Here.
    if (kept && kept.alone) {
      return (
        '<section class="sp-wd-cant" role="status" tabindex="-1"><div class="sp-wd-file">' +
        '<span class="sp-wd-badge" aria-hidden="true">' +
        icon(DOC, 24) +
        '</span><span class="sp-wd-file-words"><span class="sp-wd-file-name">' +
        esc(c.name) +
        '</span><span class="sp-wd-file-what">' +
        esc(kept.what) +
        '</span></span></div><p class="sp-wd-cant-how">' +
        esc(kept.how) +
        '</p>' +
        kept.second +
        another +
        '</section>'
      );
    }
    var second =
      c.reason === 'too_long' || c.reason === 'no_words'
        ? wordPdf(pick('Choose a PDF Instead', 'sp-btn-tint sp-wd-again', 'application/pdf,.pdf', {}))
        : another;
    return (
      '<section class="sp-wd-cant" role="alert" tabindex="-1"><div class="sp-wd-file">' +
      '<span class="sp-wd-badge sp-wd-badge-cant" aria-hidden="true">' +
      icon(says[0], 24) +
      '</span><span class="sp-wd-file-words"><span class="sp-wd-file-name">' +
      esc(c.name) +
      '</span><span class="sp-wd-file-what sp-wd-cant-what">' +
      esc(says[1]) +
      '</span></span></div><p class="sp-wd-cant-how">' +
      esc(kept ? kept.how : says[2] + copy) +
      '</p><button type="button" class="sp-btn sp-btn-primary sp-wd-paste" data-act="word-paste">' +
      icon(COPY) +
      '<span>Paste It Here</span></button>' +
      (kept ? kept.second : second) +
      '</section>'
    );
  }

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /** Replace Your Writing? (67).*/
  function askHtml(ask: NonNullable<StudentSendJob['wordAsk']>) {
    var day = '';
    if (ask.savedAt) {
      var d = new Date(ask.savedAt);
      // By hand: toLocaleDateString's short month is "Dec." in some browsers; the artboard has "Dec 3".
      if (!isNaN(d.getTime())) day = MONTHS[d.getMonth()] + ' ' + d.getDate();
    }
    return (
      '<div class="sp-wd-sheet-back" aria-hidden="true"></div>' +
      '<section class="sp-wd-ask" role="alertdialog" aria-modal="true" aria-labelledby="sp-wd-ask-title" aria-describedby="sp-wd-ask-words">' +
      '<h2 class="sp-wd-ask-title" id="sp-wd-ask-title" tabindex="-1">Replace Your Writing?</h2>' +
      '<p class="sp-wd-ask-words" id="sp-wd-ask-words">You already have writing here' +
      (day ? ', with changes you made on ' + esc(day) : '') +
      '. ' +
      esc(ask.name) +
      ' would take its place.</p>' +
      '<button type="button" class="sp-btn sp-btn-primary sp-wd-ask-btn" data-act="word-replace">' +
      icon(SWAP) +
      '<span>Replace It</span></button>' +
      '<button type="button" class="sp-btn sp-btn-tint sp-wd-ask-btn" data-act="word-keep">' +
      icon(X) +
      '<span>Keep What I Have</span></button></section>'
    );
  }

  /** What can't become writing, the sheet, and the question: each only while it is up.
   */
  function extrasHtml(send: StudentSendJob, accept: string, pick: Function) {
    return (
      cantHtml(send, accept, pick) +
      (send.wordFrom ? window.SendWordFrom.html(send.wordFrom) : '') +
      (send.wordAsk ? askHtml(send.wordAsk) : '')
    );
  }

  /** What changed, folded under the one line.*/
  function changed(word: StudentSendWord) {
    var found = word.pages.length;
    return [
      found ? count(found, 'picture goes', 'pictures go') + ' after your writing, as photos.' : '',
      word.notes ? count(word.notes, 'footnote is', 'footnotes are') + ' now at the end.' : '',
      'Fonts and colours were left out.',
      word.tracked ? 'Tracked changes are shown as accepted.' : '',
      word.comments ? 'Word comments were left out.' : '',
    ]
      .filter(Boolean)
      .map(function (l) {
        return '<li>' + esc(l) + '</li>';
      })
      .join('');
  }

  /**
   * What didn't come across, in one amber row with Send a PDF; '' when everything did.
   **/
  function missed(word: StudentSendWord, pick: Function) {
    var lines = [
      word.equations ? count(word.equations, 'equation', 'equations') + ' didn’t come across.' : '',
      word.left ? count(word.left, 'picture was', 'pictures were') + ' left out.' : '',
      word.highlight ? 'Your highlighting was left out.' : '',
    ].filter(Boolean);
    if (!lines.length) return '';
    return (
      '<div class="sp-wd-warn">' +
      icon(WARN, 16) +
      '<span class="sp-wd-warn-words">' +
      lines.map(esc).join(' ') +
      '</span>' +
      wordPdf(pick('Hand In a PDF', 'sp-btn-line sp-wd-pdf', 'application/pdf,.pdf', {})) +
      '</div>'
    );
  }

  /** Saved · Not Sent Yet, as the recording screens say it; Saving… while it goes in; Not Saved if it didn't.*/
  function status(word: StudentSendWord) {
    if (word.saving) return '<p class="sp-wd-status" role="status">Saving…</p>';
    if (!word.saved) return '<p class="sp-wd-status sp-wd-status-off" role="status">Not Saved</p>';
    return '<p class="sp-wd-status sp-wd-status-ok" role="status">' + icon(TICK, 14) + 'Saved · Not Sent Yet</p>';
  }

  /** The pictures that go along, as small photos under the writing, so the send button's count is no surprise.*/
  function picturesHtml(word: StudentSendWord) {
    if (!word.pages.length) return '';
    return (
      '<section class="sp-wd-pics" aria-label="Pictures From Your File"><h2 class="sp-wd-pics-title">' +
      esc(count(word.pages.length, 'Picture', 'Pictures') + ' From Your File') +
      '</h2><ol class="sp-wd-pics-row">' +
      word.pages
        .map(function (pg: StudentSendPage, i: number) {
          return (
            '<li><img class="sp-wd-pic" src="' +
            esc(pg.thumbUrl || pg.url) +
            '" alt="' +
            esc('Picture ' + (i + 1)) +
            '"></li>'
          );
        })
        .join('') +
      '</ol></section>'
    );
  }

  /**
   * Check Your Writing (64).
   **/
  function checkHtml(send: StudentSendJob, at: { late: boolean; head: Function }, pick: Function) {
    var word = send.word;
    var off = word!.saving ? ' disabled' : '';
    // Always "All": the words did come across; what didn't has its own line above (64).
    var all = 'All ' + count(word!.words, 'word', 'words') + ' came across.';
    return (
      at.head('Check Your Writing', 'From ' + word!.name, status(word!)) +
      '<div class="sp-wd-said">' +
      missed(word!, pick) +
      '<details class="sp-wd-more"><summary>' +
      icon(TICK, 16) +
      '<span>' +
      esc(all) +
      '</span><span class="sp-wd-more-link">What Changed</span></summary><ul class="sp-wd-changed">' +
      changed(word!) +
      '</ul></details>' +
      '<p class="sp-wd-teacher">' +
      esc('Your teacher also gets ' + word!.name + '.') +
      '</p></div>' +
      '<div class="sp-wr-sheet sp-wd-sheet-words" role="article" aria-label="Your writing from the Word file">' +
      window.WritingHtml.toHTML(word!.doc) +
      '</div>' +
      picturesHtml(word!) +
      (word!.message ? '<p class="sp-send-msg sp-msg sp-wd-msg" role="alert">' + esc(word!.message) + '</p>' : '') +
      '<div class="sp-send-foot sp-wd-foot"><button type="button" class="sp-btn sp-btn-line sp-wd-edit" data-act="word-edit"' +
      off +
      '>' +
      icon(EDIT_ICON) +
      '<span>Edit</span></button><button type="button" class="sp-btn sp-btn-primary sp-btn-big sp-wd-go" data-act="word-send"' +
      off +
      '>' +
      window.SendWriting.labelHtml(!!at.late) +
      '</button></div>'
    );
  }

  /** What a refused photo or PDF says. "Save it as a PDF first" is the plan's; the rest are the build's.
      @param res PhotoShrink's refusal @param at the PDF and send page limits */
  function refusal(res: WordRefusal, at: { pdf: number; max: number }) {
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

  return {
    hintHtml: hintHtml,
    helpHtml: helpHtml,
    busyHtml: busyHtml,
    extrasHtml: extrasHtml,
    checkHtml: checkHtml,
    refusal: refusal,
  };
})();

window.SendWordView = SendWordView; // bridge until the classic files that read it import it
