// @ts-check
/* send-ways.js — the ways in on Check and Send follow the teacher's five ticks (docs/plans/
   student-work-card-plan.md, slice P1): Photos, Files, Text Editor, Recording, Link.

   The student page's read (`work`, student_submit.work) carries each piece's `takes: { photos, files, writing,
   recording, link }` (migration 2026120205); shared/student-view.js keeps it on the piece as `send.kinds`. A read
   without it (an older server, Demo Mode's sample, an old cached page) gives no kinds, and every way in is
   decided exactly as before: Photos and Text Editor on, Files from students_send, Recording and Link from the
   recording list.

   - Use the Camera with Photos; Write It Here with Text Editor (s/send-writing.js asks takes); Paste a Link with
     Link where Record Here's block (s/rec.js, which has its own Paste a Link) is not drawn; Choose a File when it
     has something to take: images with Photos, PDFs with Files, Word files with Text Editor (s/send-word.js),
     audio with Recording (s/rec-file.js). Choose a File that would take only audio is left out beside Record
     Here's block, whose Choose an Audio File is the same.
   - The order is the board's: Record Here first when on (its block, above), then Use the Camera, Choose a File,
     Write It Here, Paste a Link; with Record Here on, Choose a File comes before Use the Camera (s/rec.css). The
     first is the filled one; with Record Here above, Record Here is, and s/rec.css tints the rest.
   - The line under them is today's for the ticks it was written for, and none for any other: "Take a photo of
     each page." with Photos alone; "Photos or Word files." and "Photos, PDFs or Word files." with Photos and
     Text Editor; the Word-PDF line with Photos and Files and no Text Editor.
   - Every page sent says where it came from (`from`: photo, pdf or word), so the server can hold a send to the
     ticks (student_submit._kind_off).
   - A send the server refuses because the ticks changed while the page was open (`kind_off`) says so in the
     page's message line, keeps every page and the writing draft, and reads `work` (and the recording list)
     again, so the buttons match.

   Loaded before s/send.js on the student page, and in the teacher app for Preview as Student
   (teacher/preview-send.js), so both draw a piece through these same functions. */
window.SendWays = (function () {
  'use strict';
  var StudentPage = /** @type {any} */ (window).StudentPage;
  var KINDS = ['photos', 'files', 'writing', 'recording', 'link'];
  /** @type {any} */ var S = null;
  var LINK_ICON =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';
  var CHANGED = 'Your teacher changed how you can send this one. Try again.';

  /** The piece's five kinds as the server read them, or null when the read had none. @param {any} p */
  function kinds(p) {
    var k = p && p.send && p.send.kinds;
    if (!k || typeof k !== 'object') return null;
    /** @type {Record<string, boolean>} */ var out = {};
    KINDS.forEach(function (n) {
      out[n] = k[n] === true;
    });
    return out;
  }

  /** Whether piece `p` takes kind `n`. Without kinds, as before: Files from students_send, the rest yes (Recording
      and Link are then the recording list's to say). @param {any} p @param {string} n */
  function takes(p, n) {
    var k = kinds(p);
    if (k) return k[n] === true;
    return n === 'files' ? !!(p && p.send && p.send.takes === 'photos_files') : true;
  }

  /** The piece a send is for, as the page draws it now. @param {any} send */
  function pieceOf(send) {
    var v = S && send && typeof StudentPage.viewOf === 'function' ? StudentPage.viewOf(S) : null;
    return (
      (v &&
        (v.work || []).filter(function (/** @type {any} */ x) {
          return x.id === send.id;
        })[0]) ||
      null
    );
  }

  /** Whether a send's piece takes kind `n`; yes when the piece is not on the page (nothing to go by). @param {any} send @param {string} n */
  function sendTakes(send, n) {
    var p = pieceOf(send);
    return p ? takes(p, n) : true;
  }

  /** What Choose a File and Add Page or File take; '' for nothing. @param {any} p */
  function accept(p) {
    var w = /** @type {any} */ (window);
    var own = [takes(p, 'photos') ? 'image/*' : '', takes(p, 'files') ? 'application/pdf' : ''].filter(Boolean);
    var word = w.SendWord ? w.SendWord.accept(p) : ''; // where writing is taken (s/send-word.js)
    var audio = w.RecFile && takes(p, 'recording') ? w.RecFile.accept(p) : ''; // a piece that takes a recording
    return (own.join(',') + word + audio).replace(/^,/, '');
  }

  /** Whether Record Here's block is drawn above (s/rec.js). @param {any} p */
  function recBlock(p) {
    var R = /** @type {any} */ (window).RecStudent;
    return !!(R && R.on() && takes(p, 'recording') && R.takes(p.id));
  }

  /** Paste a Link, here, for a piece that takes a link and has no Record Here block. @param {any} p @param {string} cls */
  function linkHtml(p, cls) {
    var k = kinds(p);
    var R = /** @type {any} */ (window).RecStudent;
    if (!k || !k.link || recBlock(p) || (R && !R.on())) return '';
    return (
      '<button type="button" class="sp-btn ' +
      cls +
      ' sp-ways-link" data-act="rec-link-start" data-piece="' +
      esc(p.id) +
      '">' +
      LINK_ICON +
      'Paste a Link</button>'
    );
  }

  /** The line under the ways in: today's, for the ticks it was written for; '' for any other. @param {any} p */
  function hint(p) {
    var k = kinds(p);
    var photos = takes(p, 'photos');
    var files = takes(p, 'files');
    var SW = /** @type {any} */ (window).SendWriting;
    var writing = !!(SW && SW.on(p));
    // Photos alone: what this page can take of the five (Write It Here only where the editor is loaded).
    var alone = !k || !(files || writing || k.recording || k.link);
    if (!photos) return '';
    if (!files && !writing) return alone ? 'Take a photo of each page.' : '';
    if (!files) return 'Photos or Word files.';
    return writing
      ? 'Photos, PDFs or Word files.'
      : 'Photos or PDFs. Working in Word, PowerPoint or Google? Save it as a PDF, then choose it here.';
  }

  /** The ways in, before any page is chosen: the first is the filled one, unless Record Here is above.
      @param {any} send @param {any} p @param {function} pick s/send.js's file chooser button */
  function startHtml(send, p, pick) {
    var w = /** @type {any} */ (window);
    var file = accept(p);
    var rec = recBlock(p);
    if (rec && file === w.RecFile.accept(p).replace(/^,/, '')) file = ''; // Choose an Audio File is above
    var first = true; // with Record Here above, s/rec.css tints them all
    var cls = function () {
      var c = first ? 'sp-btn-primary' : 'sp-btn-tint';
      first = false;
      return c;
    };
    var cam = takes(p, 'photos') ? pick('Use the Camera', cls(), 'image/*', { capture: true }) : '';
    var choose = file ? pick('Choose a File', cls(), file, { multiple: true }) : '';
    var write = w.SendWriting.startHtml(send, p);
    var link = linkHtml(p, cls());
    var words = hint(p);
    return (
      '<div class="sp-send-add sp-send-start">' +
      cam +
      choose +
      write +
      link +
      (words || w.SendWriting.on(p) ? w.SendWord.hintHtml(words, p) : '') +
      '</div>'
    );
  }

  /** Whether the send has no pages or writing to go and its piece takes none: no note and no send button then
      (a piece that takes only a recording or a link sends from its own screen). @param {any} send @param {any} p */
  function pagesOff(send, p) {
    var SW = /** @type {any} */ (window).SendWriting;
    if (!kinds(p) || send.pages.length || SW.has(send)) return false;
    return !takes(p, 'photos') && !takes(p, 'files') && !SW.on(p);
  }

  /** Where a page came from, as the server reads it: a photo, a page of a PDF, or a picture in a Word file;
      undefined when the device does not know (a page kept from before). @param {any} pg */
  function from(pg) {
    var f = pg && pg.from;
    if (!f) return undefined;
    return f === 'pdf' || f === 'word' ? f : 'photo';
  }

  /** Files chosen that the piece does not take (a photo with Photos off, a PDF with Files off): the message line
      says so, and true. @param {any} send @param {any[]} files */
  function refuse(send, files) {
    var p = pieceOf(send);
    if (!p || !kinds(p)) return false;
    var pdf = function (/** @type {any} */ f) {
      return /pdf/i.test(String(f.type || '')) || /\.pdf$/i.test(String(f.name || ''));
    };
    var image = function (/** @type {any} */ f) {
      return /^image\//i.test(String(f.type || '')) || /\.(jpe?g|png|webp|heic|heif)$/i.test(String(f.name || ''));
    };
    var words = '';
    if (!takes(p, 'photos') && files.some(image)) words = 'This one doesn’t take photos.';
    else if (!takes(p, 'files') && files.some(pdf)) words = 'This one doesn’t take PDFs.';
    if (!words) return false;
    send.message = words;
    StudentPage.paint('.sp-send-msg');
    return true;
  }

  /** `work` and the recording list read again, then the screen drawn again, so the buttons match. */
  function reread() {
    var R = /** @type {any} */ (window).RecStudent;
    if (R && R.refresh) R.refresh();
    var asked = typeof StudentPage.pageOpened === 'function' ? StudentPage.pageOpened() : null;
    if (asked && asked.then) {
      asked.then(function () {
        if (S && S.screen === 'send') StudentPage.paint();
      });
    }
  }

  /** The words for a send refused because the ticks changed (`kind_off`), or ''. The pages and the writing draft
      stay; the next press is a new send. @param {any} send @param {string} e */
  function refusal(send, e) {
    if (e !== 'kind_off') return '';
    send.request = '';
    reread();
    return CHANGED;
  }

  StudentPage.addScreens({
    file: 'send-ways',
    share: function (/** @type {any} */ state) {
      S = state;
    },
  });

  return {
    CHANGED: CHANGED,
    kinds: kinds,
    takes: takes,
    sendTakes: sendTakes,
    accept: accept,
    hint: hint,
    startHtml: startHtml,
    pagesOff: pagesOff,
    from: from,
    refuse: refuse,
    refusal: refusal,
    reread: reread,
  };
})();
