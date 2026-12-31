// @ts-check
/* send-writing.js — Write Your Work on Check and Send (W4;
   docs/plans/student-writing-plan.md, "The student: Write Your Work").
   Behind the build flag studentWriting; with it off, send.js draws and
   sends exactly as before.

   - A third way in, Write in FullVision, under Use Camera and Choose File,
     where Text Editor is ticked (s/send-ways.js draws the ways in and the
     line under them): a Word file chosen becomes writing (s/send-word.js).
   - Once there is writing, its card shows its first line as a title and
     the lines after it, with Edit; photos show below as now.
   - The hand-in button says Hand In (Hand In Late), with an upload icon. It waits while the writing's last save is
     still going in, so the send takes the writing as saved.
   - A send with writing is the writing-send route (send-start's answer,
     with the draft's revision); writing alone is handed in by that call.
     Demo Mode keeps the writing with the work sent, and Withdraw puts it
     back as the draft unless there is a newer one.

   Replace first makes the writing that was handed in the draft (WritingDrafts.keepSent), and Hand In waits for it:
   whatever goes in, a photo alone too, takes the place of what was in, and the server deletes that.

   send.js calls these at its own steps (this file loads before it); it
   keeps nothing of its own but the send it drew last. */
import { esc } from '../shared/html.ts';
import type { StudentPageState } from './student.ts';
import type { DraftKey } from './writing-drafts.ts';

export const SendWriting = (function () {
  'use strict';
  let W = null as typeof Writing | null;
  let S = null as StudentPageState | null;
  let shown = null as { send: StudentSendJob; piece: SvPiece } | null; // the send and piece Check and Send drew last
  function writing() {
    W = W || window.Writing;
    return W;
  }

  /** Whether writing can go with this piece: the flag on, the piece takes work, and Text Editor is on
      (s/send-ways.js).*/
  function on(p: SvPiece) {
    return !!(
      writing() &&
      W!.on() &&
      p &&
      p.send &&
      p.send.takes &&
      (!window.SendWays || window.SendWays.takes(p, 'writing'))
    );
  }

  /** The writing on this device for a send, if it holds anything and the piece takes writing. A draft of a
      piece whose Text Editor was turned off stays the student's draft; it does not go with a send.
     */
  function draft(send: StudentSendJob) {
    const d = writing() && (!window.SendWays || window.SendWays.sendTakes(send, 'writing')) ? W!.draftOf(send) : null;
    return d && d.chars > 0 ? d : null;
  }

  function has(send: StudentSendJob) {
    return !!draft(send);
  }

  const RETRY_MS = 5000;
  const NOT_KEPT = {
    unread: 'The writing did not load. Check the internet connection, then try again.',
    unsaved: 'Your writing could not be saved. Check the internet connection, then try again.',
  } as Record<string, string>;

  /** The first time a send is drawn its draft is asked for, and Check and Send drawn again when it is in. */
  function askOnce(send: StudentSendJob, p: SvPiece) {
    if (send.writingAsked) return;
    send.writingAsked = true;
    if (send.replace && p.send!.sent && p.send!.sent.writing > 0) return keep(send);
    read(send).then(function () {
      const d = W!.draftOf(send);
      if (d && d.chars > 0) W!.repaintSend(send);
    });
  }

  function showing(send: StudentSendJob) {
    return !!S && S.send === send && S.screen === 'send';
  }

  /** The draft asked for; on Replace, the writing handed in made the draft too. → '' or why not (WritingDrafts.keepSent). */
  function read(send: StudentSendJob, refused?: (res: StudentRouteReply) => void) {
    const mine = S;
    const { id, student, real, revision } = send;
    const w: DraftKey = { id, student, real, revision, ...(send.replace && { going: 'replace' }) };
    return window.WritingDrafts.keepSent(S, w, () => S === mine, refused).then(function (no) {
      send.writingRead = !no;
      return no;
    });
  }

  /** Before a real send starts: its writing is known, so it can't go without it. A send opened again after the page was
      closed has only its photos on the device, and on Replace another device may have handed writing in since this page was
      opened. → null, or the refusal that keeps the send waiting. */
  function ready(send: StudentSendJob): Promise<StudentRouteReply | null> {
    if (!writing() || !W!.on() || has(send)) return Promise.resolve(null);
    if (!send.replace && (send.writingRead || !window.SendWays?.sendTakes(send, 'writing')))
      return Promise.resolve(null);
    let refusal: StudentRouteReply = { ok: false, error: 'network' };
    return read(send, res => (refusal = res)).then(no => (no ? refusal : null));
  }

  /** Replace: the writing handed in made the draft, asked for until it is, while the student is here. */
  function keep(send: StudentSendJob) {
    const was = (send.writingHeld = send.writingHeld || 'reading');
    read(send).then(function (no) {
      send.writingHeld = no;
      if (no !== was) W!.repaintSend(send);
      if (!no) return;
      window.setTimeout(function () {
        if (showing(send)) return keep(send);
        send.writingAsked = false; // asked again when this send is next drawn
      }, RETRY_MS);
    });
  }

  function notKeptHtml(send: StudentSendJob) {
    const words = NOT_KEPT[send.writingHeld || ''];
    return words ? '<p class="sp-send-msg sp-msg" role="alert">' + esc(words) + '</p>' : '';
  }

  /** Withdraw, asked by `ask` once a draft with none of the writing in it has that too: it would be all the student had
      left. → the answer, or why the writing isn't safe yet. */
  function withdraw(p: SvPiece | null, student: string, ask: () => Promise<StudentRouteReply>) {
    if (!p || !p.send || !p.send.sent || !(p.send.sent.writing > 0)) return ask();
    const mine = S;
    let refusal: StudentRouteReply = { ok: false, error: 'network' };
    return window.WritingDrafts.keepSent(
      S,
      { id: p.id, student, real: true, going: 'withdraw' },
      () => S === mine,
      res => (refusal = res),
    ).then(no => (no ? refusal : ask()));
  }

  /**
   * Write in FullVision, while there is no writing yet.
   **/
  function startHtml(send: StudentSendJob, p: SvPiece) {
    if (!on(p) || has(send) || send.busy || send.writingHeld) return '';
    return (
      '<button type="button" class="sp-btn sp-btn-tint sp-wr-start" data-act="writing-open">' +
      window.SendWays.iconFor('Write in FullVision') +
      'Write in FullVision</button>'
    );
  }

  /** The writing's card: its first line as a title, the next lines under it, and Edit.*/
  function cardHtml(send: StudentSendJob, p: SvPiece) {
    if (!on(p)) return heldHtml(send, p);
    shown = { send: send, piece: p };
    askOnce(send, p);
    const d = draft(send);
    if (!d) return notKeptHtml(send);
    // Asked for now: this file loads before the writing model does.
    const lines = window.WritingModel.plainText(d.doc as WmDoc)
      .split('\n')
      .map(function (l: string) {
        return l.replace(/\t/g, ' ').trim();
      })
      .filter(Boolean);
    const title = lines[0] || '';
    const rest = lines.slice(1, 4).join(' ');
    return (
      '<section class="sp-wr-card" aria-label="Writing">' +
      '<div class="sp-wr-card-words"><p class="sp-wr-card-title">' +
      esc(title.length > 80 ? title.slice(0, 79) + '…' : title) +
      '</p>' +
      (rest ? '<p class="sp-wr-card-lines">' + esc(rest.slice(0, 240)) + '</p>' : '') +
      (d.waiting ? '<p class="sp-wr-card-saving" role="status">Saving Writing…</p>' : '') +
      '</div>' +
      (send.busy || send.writingHeld
        ? ''
        : '<button type="button" class="sp-btn sp-btn-line sp-wr-edit" data-act="writing-open" aria-label="Edit Your Writing">Edit</button>') +
      '</section>'
    );
  }

  /** Text Editor turned off while the student has writing for this piece: the writing stays their draft, and one
      line says it won't be sent (s/send-ways-held.js). The draft is asked for once, as cardHtml does.
     */
  function heldHtml(send: StudentSendJob, p: SvPiece) {
    if (!writing() || !W!.on() || !p || !p.send || !p.send.takes) return '';
    askOnce(send, p);
    const d = W!.draftOf(send);
    if (!d || !(d.chars > 0)) return notKeptHtml(send);
    return (
      '<p class="sp-send-hint sp-ways-held-line sp-wr-held" role="status">' +
      esc('Your writing is saved but will not be handed in. This assignment does not accept writing.') +
      '</p>'
    );
  }

  /** The hand-in button's words: Hand In, or Hand In Late (Colin, Dec 4 2026: "the 'send my work' button
      ... something more accurate"). It no longer counts what goes (the pages and writing are listed above it), so
      a piece with nothing added yet never reads "Send 0 Photos". */
  function label(late: boolean) {
    return late ? 'Hand In Late' : 'Hand In';
  }

  const UPLOAD = '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14"/>';
  /** The hand-in button's inside: an upload icon, then the words (or Handing In… while it goes).
   */
  function labelHtml(late: boolean, busy?: boolean) {
    return (
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      UPLOAD +
      '</svg>' +
      esc(busy ? 'Handing In…' : label(late))
    );
  }

  /**
   * The start's route and body for a send with writing; '' when there is none.
   **/
  function route(send: StudentSendJob, body: StudentRouteBody) {
    const d = draft(send);
    if (!d) return '';
    body.intent = send.revision ? 'revision' : send.replace ? 'replace' : 'new';
    body.draft_rev = d.rev;
    return 'writing-send';
  }

  /** Whether the writing has a save still to go in.*/
  function waiting(send: StudentSendJob) {
    if (send.writingHeld) return true;
    const d = writing() ? W!.draftOf(send) : null;
    return !!(d && d.waiting);
  }

  /** The words for a refusal about the writing, or '' for send.js's own. The draft is asked for again.
   */
  function refusal(send: StudentSendJob, e: string) {
    if (e !== 'draft_changed' && e !== 'no_writing') return '';
    // Another device may have handed in since: Replace then starts from that.
    if (writing() && send.replace) keep(send);
    else if (writing()) W!.prefetch(send);
    return e === 'no_writing'
      ? 'The writing is empty. Add text, then hand it in.'
      : 'Your writing was changed on another device. Check it, then hand in again.';
  }

  /** Demo Mode: the writing that goes with the work sent, taken from the drafts.*/
  function demoTake(send: StudentSendJob) {
    const d = draft(send);
    if (!d) return null;
    if (writing()) W!.sent(send);
    return { doc: d.doc, chars: d.chars };
  }

  /**
   * Demo Mode's Withdraw: the writing sent back as the draft, unless there is a newer draft.
   **/
  function demoUnsent(S: StudentPageState, student: string, id: string, rec: StudentDemoSent | undefined) {
    if (!rec || !rec.writing) return;
    S.demoWriting = S.demoWriting || {};
    const key = student + ':' + id;
    if (!S.demoWriting[key]) S.demoWriting[key] = { doc: rec.writing.doc, rev: 1 };
  }

  /** Handed in: the draft is not this device's to show any more; a Word file it came from is kept for the
      teacher (s/send-word.js).*/
  function sent(send: StudentSendJob) {
    if (writing()) W!.sent(send);
    const word = window.SendWord;
    if (word) word.handedIn(send);
  }

  /** Write in FullVision or Edit, pressed: the editor, for the send Check and Send drew last.*/
  function open(send: StudentSendJob) {
    if (shown && shown.send === send && !send.busy) W!.open(send, shown.piece);
  }

  window.StudentPage.addScreens({
    file: 'send-writing',
    share: function (state) {
      S = state;
    },
  });

  return {
    on: on,
    has: has,
    startHtml: startHtml,
    cardHtml: cardHtml,
    label: label,
    labelHtml: labelHtml,
    route: route,
    waiting: waiting,
    ready: ready,
    withdraw: withdraw,
    refusal: refusal,
    demoTake: demoTake,
    demoUnsent: demoUnsent,
    sent: sent,
    open: open,
  };
})();

window.SendWriting = SendWriting; // bridge until the classic files that read it import it
