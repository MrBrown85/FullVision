// @ts-check
/* send-kept.js — Send Just the File, on the card for a Pages file or an older Word file (.doc) (the board's
   artboard 65; Colin, Dec 1 2026: "Pages and .doc files are kept for you as downloads too, so a student can Send
   Just the File; you can't comment on those in FullVision"; docs/status/word-files.md). Behind the build flag
   keepFile: with it off, card() answers null and the card is as it was.

   - card(send, reason): the card's words and its second button for a Pages or .doc file: "Your teacher gets this
     file, but it can't become writing here, so your teacher can't comment on it. For comments, open it in Pages."
     and the copy steps, with Paste Here first and Send Just the File second. Only for a new send or a Replace
     with no photos chosen yet (a revision, or photos already in, keeps Choose Another File).
   - press('word-keep-send', send, host): the file handed in as it is, with no pages and no writing. Demo Mode
     keeps it on the device (nothing is sent); a real card through the edge function: file-start, the file to its
     one-time link, file-finish (supabase/functions/student-submit/kept-routes.ts), which checks the bytes before
     it is handed in, and is asked again when the server faults (s/send-again.ts). Then Handed In, as any send.
   - chosen(send, files, p): a PowerPoint, Excel, Keynote or Numbers file chosen on Check and Send (2026121901;
     Colin, Dec 19 2026: "student should be able to submit powerpoint files and excel docs as well. they don't need
     to convert to anything"): the same card, saying the teacher gets it as it is, with Hand In File and
     Choose Another File, wherever the piece takes files or writing. accept(p) is what Choose File adds for them.
   s/send-word.js and s/send-word-view.js call these; every text is escaped. */
import { esc } from '../shared/html.ts';
import { askAgain, uploadSaid } from './send-again.ts';

/** A kind of file kept as it is: what the server calls it, the app that opens it, and its type. */
interface KeptKind {
  kind: string;
  app: string;
  type: string;
}

export const SendKept = (function () {
  'use strict';
  const StudentPage = window.StudentPage;
  const KINDS: Record<string, KeptKind | undefined> = {
    pages: { kind: 'pages', app: 'Pages', type: 'application/vnd.apple.pages' },
    old_doc: { kind: 'doc', app: 'Word', type: 'application/msword' },
  };
  // Handed in as they are, never writing (2026121901): what the server calls each, by the file's ending.
  const ALONE: Record<string, KeptKind & { what: string }> = {
    pptx: {
      kind: 'pptx',
      app: 'PowerPoint',
      what: 'A PowerPoint File',
      type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    },
    ppt: { kind: 'ppt', app: 'PowerPoint', what: 'A PowerPoint File', type: 'application/vnd.ms-powerpoint' },
    xlsx: {
      kind: 'xlsx',
      app: 'Excel',
      what: 'An Excel File',
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    },
    xls: { kind: 'xls', app: 'Excel', what: 'An Excel File', type: 'application/vnd.ms-excel' },
    key: { kind: 'key', app: 'Keynote', what: 'A Keynote File', type: 'application/vnd.apple.keynote' },
    numbers: { kind: 'numbers', app: 'Numbers', what: 'A Numbers File', type: 'application/vnd.apple.numbers' },
  };
  const ALONE_ACCEPT = Object.keys(ALONE)
    .map(function (k) {
      return '.' + k + ',' + ALONE[k]!.type;
    })
    .join(',');
  const MAX_BYTES = 20 * 1024 * 1024;
  const SEND_ICON = '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>';
  const SAYS: Record<string, string> = {
    already_sent: 'This work is already handed in.',
    work_closed: 'This assignment is closed. Hand it in on paper.',
    grading_started: 'Grading has started. Ask your teacher.',
    class_full: 'The class has no space for more files. Tell your teacher.',
    one_at_a_time: 'Another file is still uploading. Try again when it finishes.',
    student_full: 'There is no space for more files. Tell your teacher.',
    too_many: 'Too many attempts. Wait a few minutes, then try again.',
    not_kept: 'This file could not be saved. Choose another file.',
    expired: 'The upload took too long. Try again.',
  };
  const NOT_SENT = 'The file was not handed in. Check the internet connection, then try again.';
  const SESSION_OVER = ['signed_out', 'card_stopped', 'card_expired', 'card_locked', 'closed'];

  function on() {
    const f = window.BuildFlags;
    return !!(f && f.on('keepFile'));
  }

  function kindFor(reason: string) {
    return KINDS[reason] || ALONE[reason];
  }

  function takes(send: StudentSendJob, reason: string) {
    const c = send && send.wordCant;
    const k = kindFor(reason);
    return !!(on() && k && c && c.file && c.file.size <= MAX_BYTES && !send.revision && !send.pages.length);
  }

  /** Whether piece `p` takes a file handed in as it is: where it takes files or writing.*/
  function takesAlone(p: SvPiece) {
    const W = window.SendWays;
    return !!(on() && W && (W.takes(p, 'files') || W.takes(p, 'writing')));
  }

  /** What Choose File adds for these files on piece `p`: ',.pptx,…' or ''.*/
  function accept(p: SvPiece) {
    return takesAlone(p) ? ',' + ALONE_ACCEPT : '';
  }

  /** The kind of a file handed in as it is, by its ending, or ''.*/
  function aloneKind(f: File) {
    const m = /\.([a-z]+)$/i.exec(String((f && f.name) || ''));
    const ext = m ? m[1].toLowerCase() : '';
    return Object.hasOwn(ALONE, ext) ? ext : '';
  }

  /** Files chosen on Check and Send: with a PowerPoint, Excel, Keynote or Numbers file among them, its card (the
      other files are not added); otherwise false and the files go on as before.*/
  function chosen(send: StudentSendJob, files: File[], p: SvPiece) {
    const alone = files.filter(aloneKind);
    if (!alone.length || !takesAlone(p)) return false;
    if (files.length > 1) {
      send.message =
        alone.length > 1 ? 'Choose one file at a time.' : 'Hand in ' + aloneName(alone[0]) + ' on its own.';
      StudentPage.paint('.sp-send-msg');
      return true;
    }
    const f = alone[0];
    send.keptMessage = '';
    send.wordCant = { name: String(f.name || 'File'), reason: aloneKind(f), file: f };
    StudentPage.paint('.sp-wd-cant');
    return true;
  }

  function aloneName(f: File) {
    const k = ALONE[aloneKind(f)];
    return k ? 'your ' + k.app + ' file' : 'that file';
  }

  /** The words for a file handed in as it is, when it can't be here: too big, a revision, or with pages.*/
  function aloneCant(send: StudentSendJob, k: KeptKind & { what: string }) {
    const c = send.wordCant;
    if (c && c.file && c.file.size > MAX_BYTES) return 'It is larger than 20 MB. Save it as a PDF and choose the PDF.';
    if (send.revision) {
      const a = k.what.replace(/ File$/, ' file');
      return (
        'A revision cannot be ' + a.charAt(0).toLowerCase() + a.slice(1) + '. Save it as a PDF and choose that instead.'
      );
    }
    return 'Hand it in on its own. Remove the pages above first, or save it as a PDF and choose the PDF.';
  }

  /** The card's words after its name, and its second button, for a Pages or .doc file; null for any other.
     @param steps (the copy steps for this device) */
  function card(send: StudentSendJob, reason: string, steps: string) {
    const alone = ALONE[reason];
    if (alone && on()) {
      const can = takes(send, reason);
      return {
        alone: true,
        what: alone.what,
        how: can ? 'Your teacher receives this file unchanged, to open in ' + alone.app + '.' : aloneCant(send, alone),
        second: can ? sendButton(send, 'Hand In File', 'sp-btn-primary') : '',
      };
    }
    if (!takes(send, reason)) return null;
    const k = KINDS[reason]!;
    return {
      alone: false,
      what: '',
      how:
        'Your teacher receives this file, but it cannot be converted to writing here, so your teacher cannot comment on it. ' +
        'For comments, open it in ' +
        k.app +
        '. ' +
        steps,
      second: sendButton(send, 'Hand In File Only', 'sp-btn-tint'),
    };
  }

  /** The button that hands the file in, and the sentence when it didn't go.*/
  function sendButton(send: StudentSendJob, label: string, look: string) {
    return (
      '<button type="button" class="sp-btn ' +
      look +
      ' sp-wd-again sp-wd-keep-send" data-act="word-keep-send"' +
      (send.busy || window.SendWriting.waiting(send) ? ' disabled' : '') +
      '>' +
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      SEND_ICON +
      '</svg><span>' +
      esc(send.busy ? 'Handing In…' : label) +
      '</span></button>' +
      (send.keptMessage ? '<p class="sp-send-msg sp-msg" role="alert">' + esc(send.keptMessage) + '</p>' : '')
    );
  }

  function newId() {
    const c = typeof crypto !== 'undefined' ? crypto : null;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () {
      return Math.floor(Math.random() * 16).toString(16);
    });
  }

  const keyOf = (send: StudentSendJob) => send.student + ':' + send.id;
  const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

  /** The device's own day, as YYYY-MM-DD. */
  function today() {
    const d = new Date();
    return [d.getFullYear(), ('0' + (d.getMonth() + 1)).slice(-2), ('0' + d.getDate()).slice(-2)].join('-');
  }

  /** Handed in: Handed In.*/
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
    const e = (res && typeof res.error === 'string' && res.error) || 'network';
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
    const S = host.state();
    const p = host.pieceOf(send.id);
    const due = p && p.dueDate ? String(p.dueDate).slice(0, 10) : '';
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

  /** file-finish, asked again until this student leaves the class or signs out, while the phone is online.*/
  function finish(send: StudentSendJob, host: StudentSendHost, ask: () => Promise<StudentRouteReply>) {
    const held = () => !!host.running && host.running()[keyOf(send)] === send;
    return askAgain(ask, () => (!held() ? 'gone' : offline() ? 'stop' : 'go'));
  }

  /**
   * A real card: file-start, the file to its link, file-finish.
   **/
  function real(send: StudentSendJob, file: File, k: KeptKind, host: StudentSendHost, was: StudentSendJob['step']) {
    const ask = function (route: string, body: StudentRouteBody) {
      return StudentPage.askClass(route, body, send.student);
    };
    // The same file pressed again is the same request; another file never goes in as the first one.
    if (!send.keptRequest || send.keptFile !== file) send.keptRequest = newId();
    send.keptFile = file;
    const start = {
      assessment_id: send.id,
      intent: send.replace ? 'replace' : 'new',
      kind: k.kind,
      bytes: file.size,
      request_id: send.keptRequest,
      note: String(send.note || '').slice(0, 1000) || null,
    };
    // The file takes the place of writing that was in: that is the student's draft first.
    return window.SendWriting.ready(send)
      .then(no => no || ask('file-start', start))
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
        })
          .then(uploadSaid)
          .then(function (got) {
            return got === 'up'
              ? finish(send, host, () => ask('file-finish', { submission_id: r.submission_id }))
              : null;
          });
      })
      .then(null, function () {
        return null;
      })
      .then(function (r: StudentRouteReply | null) {
        if (r && r.ok === true) return done(send);
        send.step = was;
        refused(send, r);
      });
  }

  /**
   * Send Just the File pressed.
   **/
  function go(send: StudentSendJob, host: StudentSendHost) {
    const c = send.wordCant;
    if (send.busy || !c || !takes(send, c.reason)) return Promise.resolve();
    const k = kindFor(c.reason)!;
    send.busy = true;
    send.keptMessage = '';
    StudentPage.paint();
    if (!send.real) return Promise.resolve(demo(send, host, k.kind));
    if (offline()) return Promise.resolve(refused(send, null));
    // On its way, as photos are: nothing of it can be changed, and opening the piece again shows it (s/send.ts).
    const running = host.running ? host.running() : {};
    running[keyOf(send)] = send;
    const was = send.step;
    send.step = 'sending';
    StudentPage.paint();
    return StudentPage.whileCurrent(real(send, c.file, k, host, was)).then(function () {
      if (running[keyOf(send)] === send) delete running[keyOf(send)];
    });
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
  return {
    on: on,
    card: card,
    press: press,
    accept: accept,
    chosen: chosen,
    ROUTES: { 'file-start': 1, 'file-finish': 1 },
  };
})();

window.SendKept = SendKept; // bridge until the classic files that read it import it
