// @ts-check
/* send-writing.js — Write Your Work on Check and Send (W4;
   docs/plans/student-writing-plan.md, "The student: Write Your Work").
   Behind the build flag studentWriting; with it off, send.js draws and
   sends exactly as before.

   - A third way in, Write It Here, under Use the Camera and Choose a File;
     the line under them becomes "Photos, PDFs or Word files." (or "Photos
     or Word files." for a piece that takes photos only): a Word file
     chosen becomes writing (s/send-word.js).
   - Once there is writing, its card shows its first line as a title and
     the lines after it, with Edit; photos show below as now.
   - The send button names what goes: Send My Writing, Send 2 Photos, Send
     My Writing and 2 Photos. It waits while the writing's last save is
     still going in, so the send takes the writing as saved.
   - A send with writing is the writing-send route (send-start's answer,
     with the draft's revision); writing alone is handed in by that call.
     Demo Mode keeps the writing with the work sent, and Unsend puts it
     back as the draft unless there is a newer one.

   send.js calls these at its own steps (this file loads before it); it
   keeps nothing of its own but the send it drew last. */
window.SendWriting = (function () {
  'use strict';
  /** @type {any} */ var W = null;
  /** @type {any} */ var shown = null; // the send and piece Check and Send drew last
  function writing() {
    W = W || /** @type {any} */ (window).Writing;
    return W;
  }
  /** @param {string} s */
  function esc(s) {
    return window.WritingHtml.esc(s);
  }

  /** Whether writing can go with this piece: the flag on, and the piece takes work. @param {any} p */
  function on(p) {
    return !!(writing() && W.on() && p && p.send && p.send.takes);
  }

  /** The writing on this device for a send, if it holds anything. @param {any} send */
  function draft(send) {
    var d = writing() ? W.draftOf(send) : null;
    return d && d.chars > 0 ? d : null;
  }

  /** @param {any} send */
  function has(send) {
    return !!draft(send);
  }

  /** The line under the ways in. Where writing is taken, a Word file is too (s/send-word.js). @param {any} p */
  function hint(p) {
    if (p.send.takes !== 'photos_files') return on(p) ? 'Photos or Word files.' : 'Take a photo of each page.';
    return on(p)
      ? 'Photos, PDFs or Word files.'
      : 'Photos or PDFs. Working in Word, PowerPoint or Google? Save it as a PDF, then choose it here.';
  }

  /** Write It Here, while there is no writing yet. @param {any} send @param {any} p */
  function startHtml(send, p) {
    if (!on(p) || has(send) || send.busy) return '';
    return '<button type="button" class="sp-btn sp-btn-tint sp-wr-start" data-act="writing-open">Write It Here</button>';
  }

  /** The writing's card: its first line as a title, the next lines under it, and Edit. The first time a send is
      drawn, its draft is asked for, and Check and Send drawn again when it is in. @param {any} send @param {any} p */
  function cardHtml(send, p) {
    if (!on(p)) return '';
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

  /** The send button's words: what goes. @param {any} send @param {number} n */
  function label(send, n) {
    var photos = n + ' ' + (n === 1 ? 'Photo' : 'Photos');
    if (!has(send)) return 'Send ' + photos;
    return n ? 'Send My Writing and ' + photos : 'Send My Writing';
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
    hint: hint,
    startHtml: startHtml,
    cardHtml: cardHtml,
    label: label,
    route: route,
    waiting: waiting,
    refusal: refusal,
    demoTake: demoTake,
    demoUnsent: demoUnsent,
    sent: sent,
    open: open,
  };
})();
