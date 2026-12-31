// @ts-check
/* send-ways-held.js — when the teacher's ticks change while Check and Send is open (docs/status/
   student-work-card.md, slice P1; the ticks themselves are s/send-ways.js).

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
import { esc } from '../shared/html.ts';

export const SendWaysHeld = (function () {
  'use strict';
  const StudentPage = window.StudentPage;
  const W = window.SendWays;
  // The words: one phrase throughout ("is not taking"), "this assignment", no contractions, and what to do next.
  const KIND_OFF = 'Your teacher changed how this assignment is handed in.';
  const ASK = ' Ask your teacher what to hand in.';
  const ANOTHER = ' Choose another way below.';
  const NAMES: Record<string, string> = {
    photos: 'photos',
    files: 'PDFs',
    writing: 'writing',
    recording: 'recordings',
    link: 'links',
  };

  function count(n: number, one: string, many: string) {
    return n + ' ' + (n === 1 ? one : many);
  }
  /**
   * "photos", "photos and PDFs", "photos, PDFs and writing"; with `or`, "photos or PDFs".
   *
   */
  function list(names: string[], or?: string) {
    const last = ' ' + (or || 'and') + ' ';
    return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + last + names[names.length - 1];
  }

  /** The send's pages, with those the piece no longer takes moved to `send.held` (and back when it takes them
      again). Only while nothing is going up. → the pages that go.*/
  function hold(send: StudentSendJob, p: SvPiece) {
    const held = send.held || [];
    if (!W.kinds(p) || send.busy) return send.pages;
    const ok = function (pg: StudentSendPage) {
      return W.takesPage(p, pg.from);
    };
    if (!held.length && send.pages.every(ok)) return send.pages;
    const all = send.pages.concat(held);
    send.pages = all.filter(ok);
    send.held = all.filter(function (pg: StudentSendPage) {
      return !ok(pg);
    });
    return send.pages;
  }

  /** "Your teacher is not taking photos or PDFs for this assignment."*/
  function notTaking(kinds: string[]) {
    const names = kinds.map(function (n) {
      return NAMES[n];
    });
    return 'This assignment does not accept ' + list(names, 'or') + '.';
  }

  /** The held pages, small, under the line that says they won't be sent.*/
  function heldHtml(send: StudentSendJob) {
    const held = send.held || [];
    if (!held.length) return '';
    const by: Record<string, number> = {};
    held.forEach(function (pg: StudentSendPage) {
      const n = W.needs(W.from(pg))[0];
      by[n] = (by[n] || 0) + 1;
    });
    const what = Object.keys(by).map(function (n) {
      const k = by[n];
      if (n === 'files') return count(k, 'PDF page', 'PDF pages');
      if (n === 'writing') return count(k, 'picture from your Word file', 'pictures from your Word file');
      return count(k, 'photo', 'photos');
    });
    return (
      '<section class="sp-ways-held" aria-label="Not Handed In"><p class="sp-send-hint sp-ways-held-line">' +
      esc(list(what) + ' will not be handed in.') +
      '</p><ol class="sp-send-mini sp-send-mini-waiting">' +
      held
        .map(function (pg: StudentSendPage, i: number) {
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

  /**
   * Whether Send is held: the server refused a kind and the read again showed no change.
   **/
  function blocked(send: StudentSendJob, p: SvPiece | null) {
    return !!send.blocked && send.blocked === JSON.stringify(W.kinds(p));
  }

  /**
   * What the line says once the piece is read again after kind_off.
   **/
  function afterWords(send: StudentSendJob, p: SvPiece, before: Record<string, boolean> | null) {
    const after = W.kinds(p);
    const off = W.KINDS.filter(function (n) {
      return before && after && before[n] && !after[n];
    });
    if (!off.length) {
      send.blocked = JSON.stringify(after);
      return KIND_OFF + ASK;
    }
    send.blocked = '';
    const SW = window.SendWriting;
    const going = hold(send, p).length > 0 || (SW && SW.has(send));
    const ways = after && (after.photos || after.files || after.writing || after.recording || after.link);
    return notTaking(off) + (going ? ' You can still hand in your other work.' : ways ? ANOTHER : ASK);
  }

  /** `work` and the recording list read again, then the screen drawn again so the buttons match; with `send`, its
      line then says what changed.@param [before] the piece's kinds before */
  function reread(send?: StudentSendJob | null, before?: Record<string, boolean> | null) {
    const R = window.RecStudent;
    if (R && R.refresh) R.refresh();
    const asked = typeof StudentPage.pageOpened === 'function' ? StudentPage.pageOpened() : null;
    if (!asked || !asked.then) return;
    asked.then(function () {
      const S = W.state();
      if (!S || S.screen !== 'send') return;
      const p = send && S.send === send ? W.piece(send) : null;
      if (p && !send!.busy) send!.message = afterWords(send!, p, before!);
      StudentPage.paint(p ? '.sp-send-msg' : undefined);
    });
  }

  /** The words for a send refused because the ticks changed (`kind_off`), or ''. The pages and the writing draft
      stay; the next press is a new send.*/
  function refusal(send: StudentSendJob, e: string) {
    if (e !== 'kind_off') return '';
    send.request = '';
    reread(send, W.kinds(W.piece(send)));
    return KIND_OFF;
  }

  /** The files chosen, without any the piece does not take; the line says which were left out and what to do
      instead. A PDF chosen inside the Word flow is the Word file's and goes with Text Editor.*/
  function keep(send: StudentSendJob, files: File[]) {
    const p = W.piece(send);
    if (!p || !W.kinds(p)) return files;
    const pdf = function (f: File) {
      return /pdf/i.test(String(f.type || '')) || /\.pdf$/i.test(String(f.name || ''));
    };
    const image = function (f: File) {
      return /^image\//i.test(String(f.type || '')) || /\.(jpe?g|png|webp|heic|heif)$/i.test(String(f.name || ''));
    };
    const word = function (f: File) {
      return f.fvFrom === 'word';
    };
    const photosOff = files.filter(function (f) {
      return image(f) && !W.takes(p!, word(f) ? 'writing' : 'photos');
    });
    const pdfsOff = files.filter(function (f) {
      return pdf(f) && !W.takes(p!, word(f) ? 'writing' : 'files');
    });
    send.leftOut = '';
    if (!photosOff.length && !pdfsOff.length) return files;
    const says = [];
    const added = function (k: number, one: string, many: string) {
      return count(k, one, many) + (k === 1 ? ' was not added. ' : ' were not added. ');
    };
    if (photosOff.length) says.push(added(photosOff.length, 'photo', 'photos') + notTaking(['photos']));
    if (pdfsOff.length) says.push(added(pdfsOff.length, 'PDF', 'PDFs') + notTaking(['files']));
    const k = W.kinds(p) || {};
    const other = k.photos || k.files || k.writing || k.recording || k.link;
    send.message = send.leftOut = says.join(' ') + (other ? ANOTHER : ASK);
    StudentPage.paint('.sp-send-msg');
    return files.filter(function (f) {
      return photosOff.indexOf(f) < 0 && pdfsOff.indexOf(f) < 0;
    });
  }

  /** Hand In, at the bottom of Check and Hand In (moved from s/send.js): or Handing In…; held while it could only
      be refused again.@param n the pages that go*/
  function footHtml(send: StudentSendJob, n: number, late: boolean) {
    const SW = window.SendWriting;
    const off = (!n && !SW.has(send)) || send.busy || SW.waiting(send) || blocked(send, W.piece(send));
    // A file handed in as it is says Handing In… on its own button (s/send-kept.ts).
    const mine = n > 0 || SW.has(send) || !send.wordCant;
    return (
      '<div class="sp-send-foot"><button type="button" class="sp-btn sp-btn-primary sp-btn-big sp-send-go" data-act="send-go"' +
      (off ? ' disabled' : '') +
      '>' +
      SW.labelHtml(late, send.step === 'sending' && mine) +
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
