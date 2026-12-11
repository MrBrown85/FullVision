// @ts-check
/* send-writing.js — Write Your Work on Check and Send (W4;
   docs/plans/student-writing-plan.md, "The student: Write Your Work").
   Behind the build flag studentWriting; with it off, send.js draws and
   sends exactly as before.

   - A third way in, Write It Here, under Use the Camera and Choose a File,
     where Text Editor is ticked (s/send-ways.js draws the ways in and the
     line under them): a Word file chosen becomes writing (s/send-word.js).
   - Once there is writing, its card shows its first line as a title and
     the lines after it, with Edit; photos show below as now.
   - The hand-in button says Hand It In (Hand It In Late), with an upload icon. It waits while the writing's last save is
     still going in, so the send takes the writing as saved.
   - A send with writing is the writing-send route (send-start's answer,
     with the draft's revision); writing alone is handed in by that call.
     Demo Mode keeps the writing with the work sent, and Unsend puts it
     back as the draft unless there is a newer one.

   send.js calls these at its own steps (this file loads before it); it
   keeps nothing of its own but the send it drew last. */
import { esc } from '../shared/html.js';

export const SendWriting = (function () {
  'use strict';
  /** @type {any} */ var W = null;
  /** @type {any} */ var shown = null; // the send and piece Check and Send drew last
  function writing() {
    W = W || /** @type {any} */ (window).Writing;
    return W;
  }

  /** Whether writing can go with this piece: the flag on, the piece takes work, and Text Editor is on
      (s/send-ways.js). @param {any} p */
  function on(p) {
    return !!(
      writing() &&
      W.on() &&
      p &&
      p.send &&
      p.send.takes &&
      (!window.SendWays || window.SendWays.takes(p, 'writing'))
    );
  }

  /** The writing on this device for a send, if it holds anything and the piece takes writing. A draft of a
      piece whose Text Editor was turned off stays the student's draft; it does not go with a send.
      @param {any} send */
  function draft(send) {
    var d = writing() && (!window.SendWays || window.SendWays.sendTakes(send, 'writing')) ? W.draftOf(send) : null;
    return d && d.chars > 0 ? d : null;
  }

  /** @param {any} send */
  function has(send) {
    return !!draft(send);
  }

  /** Write It Here, while there is no writing yet. @param {any} send @param {any} p */
  function startHtml(send, p) {
    if (!on(p) || has(send) || send.busy) return '';
    return (
      '<button type="button" class="sp-btn sp-btn-tint sp-wr-start" data-act="writing-open">' +
      /** @type {any} */ (window).SendWays.iconFor('Write It Here') +
      'Write It Here</button>'
    );
  }

  /** The writing's card: its first line as a title, the next lines under it, and Edit. The first time a send is
      drawn, its draft is asked for, and Check and Send drawn again when it is in. @param {any} send @param {any} p */
  function cardHtml(send, p) {
    if (!on(p)) return heldHtml(send, p);
    shown = { send: send, piece: p };
    if (!send.writingAsked) {
      send.writingAsked = true;
      W.prefetch(send).then(function (/** @type {any} */ d) {
        if (d && d.chars > 0) W.repaintSend(send);
      });
    }
    var d = draft(send);
    if (!d) return '';
    // Asked for now: this file loads before the writing model does.
    var lines = window.WritingModel.plainText(d.doc)
      .split('\n')
      .map(function (/** @type {string} */ l) {
        return l.replace(/\t/g, ' ').trim();
      })
      .filter(Boolean);
    var title = lines[0] || '';
    var rest = lines.slice(1, 4).join(' ');
    return (
      '<section class="sp-wr-card" aria-label="Your Writing">' +
      '<div class="sp-wr-card-words"><p class="sp-wr-card-title">' +
      esc(title.length > 80 ? title.slice(0, 79) + '…' : title) +
      '</p>' +
      (rest ? '<p class="sp-wr-card-lines">' + esc(rest.slice(0, 240)) + '</p>' : '') +
      (d.waiting ? '<p class="sp-wr-card-saving" role="status">Saving your writing…</p>' : '') +
      '</div>' +
      (send.busy
        ? ''
        : '<button type="button" class="sp-btn sp-btn-line sp-wr-edit" data-act="writing-open" aria-label="Edit Your Writing">Edit</button>') +
      '</section>'
    );
  }

  /** Text Editor turned off while the student has writing for this piece: the writing stays their draft, and one
      line says it won't be sent (s/send-ways-held.js). The draft is asked for once, as cardHtml does.
      @param {any} send @param {any} p */
  function heldHtml(send, p) {
    if (!writing() || !W.on() || !p || !p.send || !p.send.takes) return '';
    if (!send.writingAsked) {
      send.writingAsked = true;
      W.prefetch(send).then(function (/** @type {any} */ d) {
        if (d && d.chars > 0) W.repaintSend(send);
      });
    }
    var d = W.draftOf(send);
    if (!d || !(d.chars > 0)) return '';
    return (
      '<p class="sp-send-hint sp-ways-held-line sp-wr-held" role="status">' +
      esc('Your writing is saved. It will not be sent. Your teacher is not taking writing for this assignment.') +
      '</p>'
    );
  }

  /** The hand-in button's words: Hand It In, or Hand It In Late (Colin, Dec 4 2026: "the 'send my work' button
      ... something more accurate"). It no longer counts what goes (the pages and writing are listed above it), so
      a piece with nothing added yet never reads "Send 0 Photos". @param {boolean} [late] */
  function label(late) {
    return late ? 'Hand It In Late' : 'Hand It In';
  }

  const UPLOAD = '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14"/>';
  /** The hand-in button's inside: an upload icon, then the words (or Handing In… while it goes).
      @param {boolean} late @param {boolean} [busy] */
  function labelHtml(late, busy) {
    return (
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      UPLOAD +
      '</svg>' +
      esc(busy ? 'Handing In…' : label(late))
    );
  }

  /** The start's route and body for a send with writing; '' when there is none. @param {any} send @param {any} body */
  function route(send, body) {
    var d = draft(send);
    if (!d) return '';
    body.intent = send.revision ? 'revision' : send.replace ? 'replace' : 'new';
    body.draft_rev = d.rev;
    return 'writing-send';
  }

  /** Whether the writing has a save still to go in. @param {any} send */
  function waiting(send) {
    var d = writing() ? W.draftOf(send) : null;
    return !!(d && d.waiting);
  }

  /** The words for a refusal about the writing, or '' for send.js's own. The draft is asked for again.
      @param {any} send @param {string} e */
  function refusal(send, e) {
    if (e !== 'draft_changed' && e !== 'no_writing') return '';
    if (writing()) W.prefetch(send);
    return e === 'no_writing'
      ? 'There’s nothing in your writing yet. Write something, then send it.'
      : 'Your writing was changed on another device. Check it, then send again.';
  }

  /** Demo Mode: the writing that goes with the work sent, taken from the drafts. @param {any} send */
  function demoTake(send) {
    var d = draft(send);
    if (!d) return null;
    if (writing()) W.sent(send);
    return { doc: d.doc, chars: d.chars };
  }

  /** Demo Mode's Unsend: the writing sent back as the draft, unless there is a newer draft. @param {any} S @param {any} student @param {string} id @param {any} rec */
  function demoUnsent(S, student, id, rec) {
    if (!rec || !rec.writing) return;
    S.demoWriting = S.demoWriting || {};
    var key = student + ':' + id;
    if (!S.demoWriting[key]) S.demoWriting[key] = { doc: rec.writing.doc, rev: 1 };
  }

  /** Handed in: the draft is not this device's to show any more; a Word file it came from is kept for the
      teacher (s/send-word.js). @param {any} send */
  function sent(send) {
    if (writing()) W.sent(send);
    var word = /** @type {any} */ (window).SendWord;
    if (word) word.handedIn(send);
  }

  /** Write It Here or Edit, pressed: the editor, for the send Check and Send drew last. @param {any} send */
  function open(send) {
    if (shown && shown.send === send && !send.busy) W.open(send, shown.piece);
  }

  return {
    on: on,
    has: has,
    startHtml: startHtml,
    cardHtml: cardHtml,
    label: label,
    labelHtml: labelHtml,
    route: route,
    waiting: waiting,
    refusal: refusal,
    demoTake: demoTake,
    demoUnsent: demoUnsent,
    sent: sent,
    open: open,
  };
})();

window.SendWriting = SendWriting; // bridge until the classic files that read it import it
