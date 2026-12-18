// @ts-check
/* send-kept.js — Send Just the File, on the card for a Pages file or an older Word file (.doc) (the board's
   artboard 65; Colin, Dec 1 2026: "Pages and .doc files are kept for you as downloads too, so a student can Send
   Just the File; you can't comment on those in FullVision"; docs/plans/word-files-plan.md). Behind the build flag
   keepFile: with it off, card() answers null and the card is as it was.

   - card(send, reason): the card's words and its second button for a Pages or .doc file: "Your teacher gets this
     file, but it can't become writing here, so your teacher can't comment on it. For comments, open it in Pages."
     and the copy steps, with Paste It Here first and Send Just the File second. Only for a new send or a Replace
     with no photos chosen yet (a revision, or photos already in, keeps Choose Another File).
   - press('word-keep-send', send, host): the file handed in as it is, with no pages and no writing. Demo Mode
     keeps it on the device (nothing is sent); a real card through the edge function: file-start, the file to its
     one-time link, file-finish (supabase/functions/student-submit/kept-routes.ts), which checks the bytes before
     it is handed in. Then Sent to Your Teacher, as any send.
   s/send-word.js and s/send-word-view.js call these; every text is escaped. */
import { esc } from '../shared/html.ts';

/** A kind of file kept as it is: what the server calls it, the app that opens it, and its type. */
interface KeptKind {
  kind: string;
  app: string;
  type: string;
}

export const SendKept = (function () {
  'use strict';
  var StudentPage = window.StudentPage;
  var KINDS: Record<string, KeptKind | undefined> = {
    pages: { kind: 'pages', app: 'Pages', type: 'application/vnd.apple.pages' },
    old_doc: { kind: 'doc', app: 'Word', type: 'application/msword' },
  };
  var MAX_BYTES = 20 * 1024 * 1024;
  var SEND_ICON = '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>';
  var SAYS: Record<string, string> = {
    already_sent: 'This is already in. Your teacher has it.',
    work_closed: 'This one is closed. Hand it in on paper.',
    grading_started: 'Your teacher has started grading this. Ask your teacher instead.',
    class_full: 'Your class has no room for more files. Tell your teacher.',
    one_at_a_time: 'Another file of yours is still sending. Try again when it is in.',
    student_full: 'You have no room for more files. Tell your teacher.',
    too_many: 'That was a lot of tries. Wait a few minutes, then try again.',
    not_kept: 'That file couldn’t be kept. Paste it here instead, or choose another file.',
    expired: 'That took too long. Try again.',
  };
  var NOT_SENT = 'It didn’t send. Check your connection, then try again.';
  var SESSION_OVER = ['signed_out', 'card_stopped', 'card_expired', 'card_locked', 'closed'];

  function on() {
    var f = window.BuildFlags;
    return !!(f && f.on('keepFile'));
  }

  function takes(send: StudentSendJob, reason: string) {
    var c = send && send.wordCant;
    var k = KINDS[reason];
    return !!(on() && k && c && c.file && c.file.size <= MAX_BYTES && !send.revision && !send.pages.length);
  }

  /** The card's words after its name, and its second button, for a Pages or .doc file; null for any other.
     @param steps (the copy steps for this device) */
  function card(send: StudentSendJob, reason: string, steps: string) {
    if (!takes(send, reason)) return null;
    var k = KINDS[reason]!;
    return {
      how:
        'Your teacher gets this file, but it can’t become writing here, so your teacher can’t comment on it. ' +
        'For comments, open it in ' +
        k.app +
        '. ' +
        steps,
      second:
        '<button type="button" class="sp-btn sp-btn-tint sp-wd-again sp-wd-keep-send" data-act="word-keep-send"' +
        (send.busy ? ' disabled' : '') +
        '>' +
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
        SEND_ICON +
        '</svg><span>' +
        esc(send.busy ? 'Handing In…' : 'Hand In Just the File') +
        '</span></button>' +
        (send.keptMessage ? '<p class="sp-send-msg sp-msg" role="alert">' + esc(send.keptMessage) + '</p>' : ''),
    };
  }

  function newId() {
    var c = typeof crypto !== 'undefined' ? crypto : null;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () {
      return Math.floor(Math.random() * 16).toString(16);
    });
  }

  /** The device's own day, as YYYY-MM-DD. */
  function today() {
    var d = new Date();
    return [d.getFullYear(), ('0' + (d.getMonth() + 1)).slice(-2), ('0' + d.getDate()).slice(-2)].join('-');
  }

  /** Handed in: Sent to Your Teacher.*/
  function done(send: StudentSendJob) {
    send.busy = false;
    send.wordCant = null;
    send.keptMessage = '';
    send.keptRequest = '';
    send.sentAt = Date.now();
    send.step = 'sent';
    StudentPage.paint('#sp-send-title');
    // The Assignments list asks `work` again, so it shows the piece as sent.
    if (send.real && typeof StudentPage.pageOpened === 'function') StudentPage.pageOpened();
  }

  /**
   * Not sent: a sentence on the card, which stays.
   **/
  function refused(send: StudentSendJob, res: StudentRouteReply | null) {
    var e = (res && typeof res.error === 'string' && res.error) || 'network';
    send.busy = false;
    if (SESSION_OVER.indexOf(e) >= 0 && typeof StudentPage.sessionRefused === 'function') {
      return StudentPage.sessionRefused({ ok: false, error: e });
    }
    if (e === 'not_kept' || e === 'expired') send.keptRequest = '';
    send.keptMessage = SAYS[e] || NOT_SENT;
    StudentPage.paint('.sp-wd-cant .sp-msg');
  }

  /**
   * Demo Mode: kept on this device, as Demo Mode's sends are; nothing is sent.
   **/
  function demo(send: StudentSendJob, host: StudentSendHost, kind: string) {
    var S = host.state();
    var p = host.pieceOf(send.id);
    var due = p && p.dueDate ? String(p.dueDate).slice(0, 10) : '';
    S.demoSent[send.id] = {
      id: 'demo-sub-' + send.id + '-' + Date.now().toString(36),
      at: new Date().toISOString(),
      late: !!due && today() > due,
      note: String(send.note || '').slice(0, 1000),
      followedPlan: null,
      pages: [],
      teacherPages: 0,
      writing: null,
      kept: kind,
    };
    done(send);
  }

  /**
   * A real card: file-start, the file to its link, file-finish.
   **/
  function real(send: StudentSendJob, file: File, k: KeptKind) {
    var ask = function (route: string, body: StudentRouteBody) {
      return StudentPage.askClass(route, body, send.student);
    };
    send.keptRequest = send.keptRequest || newId();
    return ask('file-start', {
      assessment_id: send.id,
      intent: send.replace ? 'replace' : 'new',
      kind: k.kind,
      bytes: file.size,
      request_id: send.keptRequest,
      note: String(send.note || '').slice(0, 1000) || null,
    })
      .then(function (r: StudentRouteReply) {
        if (!r || r.ok !== true) return r;
        if (r.state === 'sent') return r;
        if (typeof r.upload_url !== 'string' || !/^https:\/\//.test(r.upload_url)) return null;
        return fetch(r.upload_url, {
          method: 'PUT',
          body: file,
          headers: { 'Content-Type': k.type },
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
        }).then(function (res) {
          return res.ok ? ask('file-finish', { submission_id: r.submission_id }) : null;
        });
      })
      .then(null, function () {
        return null;
      })
      .then(function (r: StudentRouteReply | null) {
        if (r && r.ok === true) return done(send);
        refused(send, r);
      });
  }

  /**
   * Send Just the File pressed.
   **/
  function go(send: StudentSendJob, host: StudentSendHost) {
    var c = send.wordCant;
    if (send.busy || !c || !takes(send, c.reason)) return Promise.resolve();
    var k = KINDS[c.reason]!;
    send.busy = true;
    send.keptMessage = '';
    StudentPage.paint();
    if (!send.real) return Promise.resolve(demo(send, host, k.kind));
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve(refused(send, null));
    return StudentPage.whileCurrent(real(send, c.file, k));
  }

  /**
   *@param host → true when the press was this file's.
   */
  function press(act: string, send: StudentSendJob, host: StudentSendHost) {
    if (act !== 'word-keep-send' || !on()) return false;
    go(send, host);
    return true;
  }

  // The routes this file asks (supabase/functions/student-submit/kept-routes.ts); s/app.js's CLASS_ROUTES takes them in,
  // so this file loads before it.
  return { on: on, card: card, press: press, ROUTES: { 'file-start': 1, 'file-finish': 1 } };
})();

window.SendKept = SendKept; // bridge until the classic files that read it import it
