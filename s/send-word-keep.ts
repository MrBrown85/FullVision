import type { StudentPageState } from './student.ts';
import type { WordOk } from '../shared/word-writing.ts'; // @ts-check
/* send-word-keep.js — what s/send-word.js keeps for a Word file chosen on Check and Send (docs/status/
   word-files.md): its pictures as pages, its writing as the piece's draft, and, once handed in, the Word file
   itself for the teacher (Colin, Dec 1 2026). Moved out of send-word.js to keep each file to 400 lines.

   pictures(send, list, host)  the file's pictures as pages, while the send has room: { pages, left }
   started(S, send)            whether there is writing a Word file would replace: { yes, savedAt }
   keep(S, send, host)         the writing saved as the draft (WritingDrafts.save) → Promise of true when kept
   dropWriting(send, host)     Send a PDF: the writing from the Word file deleted from the draft
   handedIn(send)              a real send's Word file to the edge function (original-start, the upload,
                               original-finish), quietly */
export const SendWordKeep = (function () {
  'use strict';
  const StudentPage = window.StudentPage;

  /** The file's pictures as pages, while the send has room: {pages, left}. A picture the browser can't draw,
      or too small to read, is left out.*/
  function pictures(send: StudentSendJob, list: WordOk['pictures'], host: StudentSendHost) {
    const prepare = host.prepare();
    const room = send.room - send.pages.length;
    const pages: StudentSendPage[] = [];
    let left = 0;
    let chain = Promise.resolve();
    list.forEach(function (pic, i) {
      chain = chain.then(function () {
        if (pages.length >= room || typeof prepare !== 'function') {
          left++;
          return;
        }
        const ext = (/image\/(\w+)/.exec(pic.type) || [])[1] || 'bin';
        const f = new File([pic.bytes], 'picture-' + (i + 1) + '.' + ext, { type: pic.type });
        return Promise.resolve(prepare(f, { maxPages: 1 })).then(
          function (res) {
            if (!res || !res.ok || res.pages.length !== 1) left++;
            else pages.push(host.pageOf(send, res.pages[0], 'word'));
          },
          function () {
            left++;
          },
        );
      });
    });
    return chain.then(function () {
      return { pages: pages, left: left };
    });
  }

  /** The writing's last save from the editor, if one is still going in: a Word file is read against the
      draft as saved. → Promise, once it is in (or after ten seconds).*/
  function settled(send: StudentSendJob) {
    const D = window.WritingDrafts;
    let waited = 0;
    return new Promise<void>(function (done) {
      (function look() {
        const d = D.draftOf(send);
        if (!(d && d.waiting) || waited >= 10000) return done(undefined);
        waited += 100;
        window.setTimeout(look, 100);
      })();
    });
  }

  /** Whether the student has writing for this piece that a Word file would take the place of: { yes, savedAt }.
   */
  function started(S: StudentPageState, send: StudentSendJob) {
    const D = window.WritingDrafts;
    const w = { id: send.id, student: send.student, real: !!send.real, revision: !!send.revision };
    return settled(send).then(function () {
      const mine = D.draftOf(send);
      return D.fetch(S, w).then(function (got) {
        const yes = got
          ? !!(got.rev || (got.fromSent && !send.revision)) &&
            window.WritingModel.charCount(got.doc as Parameters<typeof WritingModel.charCount>[0]) > 0
          : !!(mine && mine.chars > 0);
        return { yes: yes, savedAt: (got && got.savedAt) || '' };
      });
    });
  }

  /** The writing kept as the piece's draft, against the draft's revision as it stands, once more if another
      device saved meanwhile. → Promise of true when kept.*/
  function keep(S: StudentPageState, send: StudentSendJob, host: StudentSendHost) {
    const D = window.WritingDrafts;
    const word = send.word;
    const w = { id: send.id, student: send.student, real: !!send.real, revision: !!send.revision, rev: 0 };
    const alive = function () {
      return host.state() === S;
    };
    let tries = 0;
    function attempt(): Promise<boolean> {
      return settled(send).then(tryOnce);
    }
    function tryOnce(): Promise<boolean> {
      return D.fetch(S, w).then(function (got) {
        if (!got) return false;
        w.rev = got.rev;
        return D.save(S, w, word!.doc, alive).then(function (res) {
          if (res && res.ok === true) {
            D.remember({ id: w.id, student: w.student, doc: word!.doc, rev: res.rev!, dirty: false, saving: false });
            return true;
          }
          if (res && res.error === 'changed' && ++tries < 2) return attempt();
          return false;
        });
      });
    }
    return attempt();
  }
  /** Send a PDF, on Check Writing: the writing from the Word file goes (the draft is deleted), and the PDF
      chosen is added as pages instead.*/
  function dropWriting(send: StudentSendJob, host: StudentSendHost) {
    const D = window.WritingDrafts;
    const S = host.state();
    const w = { id: send.id, student: send.student, real: !!send.real, revision: !!send.revision, rev: 0 };
    send.word = null;
    send.wordFile = null;
    send.step = 'check';
    return D.fetch(S, w).then(function (got) {
      if (!got || !got.rev) return;
      w.rev = got.rev;
      return D.save(S, w, null, function () {
        return host.state() === S;
      }).then(function () {
        D.remember({
          id: w.id,
          student: w.student,
          doc: window.WritingModel.empty(),
          rev: 0,
          dirty: false,
          saving: false,
        });
      });
    });
  }

  /** Handed in (SendWriting.sent): a real send whose writing came from a Word file keeps that file for the
      teacher (Colin, Dec 1 2026), through original-start, the file to its one-time link, and original-finish;
      the edge function checks it is a Word document before it is kept. Quietly: the writing is in either way,
      and nothing of the file stays on this device.*/
  function handedIn(send: StudentSendJob) {
    const file = send.wordFile;
    send.wordFile = null;
    if (!file || !send.real || !send.submission || typeof StudentPage.askClass !== 'function') return Promise.resolve();
    const ask = function (route: string, body: StudentRouteBody) {
      return StudentPage.askClass(route, Object.assign({ submission_id: send.submission }, body), send.student);
    };
    return ask('original-start', { bytes: file.size })
      .then(function (r: StudentRouteReply) {
        if (!r || r.ok !== true || typeof r.upload_url !== 'string' || !/^https:\/\//.test(r.upload_url)) return null;
        return fetch(r.upload_url, {
          method: 'PUT',
          body: file,
          headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
        }).then(function (res) {
          return res.ok ? ask('original-finish', {}) : null;
        });
      })
      .then(null, function () {
        return null;
      });
  }

  return { pictures: pictures, started: started, keep: keep, dropWriting: dropWriting, handedIn: handedIn };
})();

window.SendWordKeep = SendWordKeep; // bridge until the classic files that read it import it
