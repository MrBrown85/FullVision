// @ts-check
/* send-ways-held.js — when the teacher's ticks change while Check and Send is open (docs/plans/
   student-work-card-plan.md, slice P1; the ticks themselves are s/send-ways.js).

   - A send the server refuses because a kind is off (`kind_off`) says one sentence, the same on every screen
     (KIND_OFF; s/rec-words.js has it too), starts a new send next time, and reads the piece again (`work` and
     the recording list). Once that is in, the line says what the teacher turned off and what to do now.
   - Pages the piece no longer takes (a photo with Photos off, a PDF's page with Files off, a page from a Word
     file with Text Editor off) are held: kept on this screen, under one line saying they won't be sent, and left
     out of the send, so Send sends the rest. They go back into the send if the tick comes back on.
   - When the read shows nothing changed, Send is held too (it could only be refused again), and the line says to
     ask the teacher.
   - Files chosen that the piece does not take are left out as they are chosen, and the line says which and what
     to do instead; the rest are added.
   s/send.js calls hold, heldHtml, blocked, keep and refusal; s/rec-shape.js calls reread. */
import { esc } from '../shared/html.js';

export const SendWaysHeld = (function () {
  'use strict';
  var StudentPage = /** @type {any} */ (window).StudentPage;
  var W = window.SendWays;
  // The words: one phrase throughout ("is not taking"), "this assignment", no contractions, and what to do next.
  var KIND_OFF = 'Your teacher changed how to send this assignment.';
  var ASK = ' Ask your teacher what to send.';
  var ANOTHER = ' Choose another way to send it below.';
  /** @type {Record<string, string>} */
  var NAMES = { photos: 'photos', files: 'PDFs', writing: 'writing', recording: 'recordings', link: 'links' };

  /** @param {number} n @param {string} one @param {string} many */
  function count(n, one, many) {
    return n + ' ' + (n === 1 ? one : many);
  }
  /** "photos", "photos and PDFs", "photos, PDFs and writing"; with `or`, "photos or PDFs". @param {string[]} names @param {string} [or] */
  function list(names, or) {
    var last = ' ' + (or || 'and') + ' ';
    return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + last + names[names.length - 1];
  }

  /** The send's pages, with those the piece no longer takes moved to `send.held` (and back when it takes them
      again). Only while nothing is going up. → the pages that go. @param {any} send @param {any} p */
  function hold(send, p) {
    var held = send.held || [];
    if (!W.kinds(p) || send.busy) return send.pages;
    var ok = function (/** @type {any} */ pg) {
      return W.takesPage(p, pg.from);
    };
    if (!held.length && send.pages.every(ok)) return send.pages;
    var all = send.pages.concat(held);
    send.pages = all.filter(ok);
    send.held = all.filter(function (/** @type {any} */ pg) {
      return !ok(pg);
    });
    return send.pages;
  }

  /** "Your teacher is not taking photos or PDFs for this assignment." @param {string[]} kinds */
  function notTaking(kinds) {
    var names = kinds.map(function (n) {
      return NAMES[n];
    });
    return 'Your teacher is not taking ' + list(names, 'or') + ' for this assignment.';
  }

  /** The held pages, small, under the line that says they won't be sent. @param {any} send */
  function heldHtml(send) {
    var held = send.held || [];
    if (!held.length) return '';
    /** @type {Record<string, number>} */ var by = {};
    held.forEach(function (/** @type {any} */ pg) {
      var n = W.needs(W.from(pg))[0];
      by[n] = (by[n] || 0) + 1;
    });
    var what = Object.keys(by).map(function (n) {
      var k = by[n];
      if (n === 'files') return count(k, 'PDF page', 'PDF pages');
      if (n === 'writing') return count(k, 'picture from your Word file', 'pictures from your Word file');
      return count(k, 'photo', 'photos');
    });
    return (
      '<section class="sp-ways-held" aria-label="Not Sent"><p class="sp-send-hint sp-ways-held-line">' +
      esc(list(what) + ' will not be sent.') +
      '</p><ol class="sp-send-mini sp-send-mini-waiting">' +
      held
        .map(function (/** @type {any} */ pg, /** @type {number} */ i) {
          return (
            '<li class="sp-send-page"><img class="sp-send-mini-img" src="' +
            esc(pg.thumbUrl || pg.url) +
            '" alt="' +
            esc('Not handed in, page ' + (i + 1)) +
            '"></li>'
          );
        })
        .join('') +
      '</ol></section>'
    );
  }

  /** Whether Send is held: the server refused a kind and the read again showed no change. @param {any} send @param {any} p */
  function blocked(send, p) {
    return !!send.blocked && send.blocked === JSON.stringify(W.kinds(p));
  }

  /** What the line says once the piece is read again after kind_off. @param {any} send @param {any} p @param {any} before */
  function afterWords(send, p, before) {
    var after = W.kinds(p);
    var off = W.KINDS.filter(function (n) {
      return before && after && before[n] && !after[n];
    });
    if (!off.length) {
      send.blocked = JSON.stringify(after);
      return KIND_OFF + ASK;
    }
    send.blocked = '';
    var SW = /** @type {any} */ (window).SendWriting;
    var going = hold(send, p).length > 0 || (SW && SW.has(send));
    var ways = after && (after.photos || after.files || after.writing || after.recording || after.link);
    return notTaking(off) + (going ? ' You can still send your other work.' : ways ? ANOTHER : ASK);
  }

  /** `work` and the recording list read again, then the screen drawn again so the buttons match; with `send`, its
      line then says what changed. @param {any} [send] @param {any} [before] the piece's kinds before */
  function reread(send, before) {
    var R = /** @type {any} */ (window).RecStudent;
    if (R && R.refresh) R.refresh();
    var asked = typeof StudentPage.pageOpened === 'function' ? StudentPage.pageOpened() : null;
    if (!asked || !asked.then) return;
    asked.then(function () {
      var S = W.state();
      if (!S || S.screen !== 'send') return;
      var p = send && S.send === send ? W.piece(send) : null;
      if (p && !send.busy) send.message = afterWords(send, p, before);
      StudentPage.paint(p ? '.sp-send-msg' : undefined);
    });
  }

  /** The words for a send refused because the ticks changed (`kind_off`), or ''. The pages and the writing draft
      stay; the next press is a new send. @param {any} send @param {string} e */
  function refusal(send, e) {
    if (e !== 'kind_off') return '';
    send.request = '';
    reread(send, W.kinds(W.piece(send)));
    return KIND_OFF;
  }

  /** The files chosen, without any the piece does not take; the line says which were left out and what to do
      instead. A PDF chosen inside the Word flow is the Word file's and goes with Text Editor. @param {any} send @param {any[]} files */
  function keep(send, files) {
    var p = W.piece(send);
    if (!p || !W.kinds(p)) return files;
    var pdf = function (/** @type {any} */ f) {
      return /pdf/i.test(String(f.type || '')) || /\.pdf$/i.test(String(f.name || ''));
    };
    var image = function (/** @type {any} */ f) {
      return /^image\//i.test(String(f.type || '')) || /\.(jpe?g|png|webp|heic|heif)$/i.test(String(f.name || ''));
    };
    var word = function (/** @type {any} */ f) {
      return f.fvFrom === 'word';
    };
    var photosOff = files.filter(function (f) {
      return image(f) && !W.takes(p, word(f) ? 'writing' : 'photos');
    });
    var pdfsOff = files.filter(function (f) {
      return pdf(f) && !W.takes(p, word(f) ? 'writing' : 'files');
    });
    send.leftOut = '';
    if (!photosOff.length && !pdfsOff.length) return files;
    var says = [];
    var added = function (/** @type {number} */ k, /** @type {string} */ one, /** @type {string} */ many) {
      return count(k, one, many) + (k === 1 ? ' was not added. ' : ' were not added. ');
    };
    if (photosOff.length) says.push(added(photosOff.length, 'photo', 'photos') + notTaking(['photos']));
    if (pdfsOff.length) says.push(added(pdfsOff.length, 'PDF', 'PDFs') + notTaking(['files']));
    var k = W.kinds(p) || {};
    var other = k.photos || k.files || k.writing || k.recording || k.link;
    send.message = send.leftOut = says.join(' ') + (other ? ANOTHER : ASK);
    StudentPage.paint('.sp-send-msg');
    return files.filter(function (f) {
      return photosOff.indexOf(f) < 0 && pdfsOff.indexOf(f) < 0;
    });
  }

  /** Hand It In, at the bottom of Check and Hand In (moved from s/send.js): or Handing In…; held while it could only
      be refused again. @param {any} send @param {number} n the pages that go @param {boolean} late */
  function footHtml(send, n, late) {
    var SW = /** @type {any} */ (window).SendWriting;
    var off = (!n && !SW.has(send)) || send.busy || SW.waiting(send) || blocked(send, W.piece(send));
    return (
      '<div class="sp-send-foot"><button type="button" class="sp-btn sp-btn-primary sp-btn-big sp-send-go" data-act="send-go"' +
      (off ? ' disabled' : '') +
      '>' +
      SW.labelHtml(late, send.step === 'sending') +
      '</button></div>'
    );
  }

  return {
    KIND_OFF: KIND_OFF,
    footHtml: footHtml,
    hold: hold,
    heldHtml: heldHtml,
    blocked: blocked,
    keep: keep,
    refusal: refusal,
    reread: reread,
  };
})();

window.SendWaysHeld = SendWaysHeld; // bridge until the classic files that read it import it
