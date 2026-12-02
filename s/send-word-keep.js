// @ts-check
/* send-word-keep.js — what s/send-word.js keeps for a Word file chosen on Check and Send (docs/plans/
   word-files-plan.md): its pictures as pages, its writing as the piece's draft, and, once handed in, the Word file
   itself for the teacher (Colin, Dec 1 2026). Moved out of send-word.js to keep each file to 400 lines.

   pictures(send, list, host)  the file's pictures as pages, while the send has room: { pages, left }
   started(S, send)            whether there is writing a Word file would replace: { yes, savedAt }
   keep(S, send, host)         the writing saved as the draft (WritingDrafts.save) → Promise of true when kept
   dropWriting(send, host)     Send a PDF: the writing from the Word file deleted from the draft
   handedIn(send)              a real send's Word file to the edge function (original-start, the upload,
                               original-finish), quietly */
window.SendWordKeep = (function () {
  'use strict';
  var StudentPage = /** @type {any} */ (window).StudentPage;

  /** The file's pictures as pages, while the send has room: {pages, left}. A picture the browser can't draw,
      or too small to read, is left out. @param {any} send @param {any[]} list @param {any} host */
  function pictures(send, list, host) {
    // A Word file's pictures are pages only where Files is ticked; elsewhere they are left out (s/send-ways.js).
    var prepare = !window.SendWays || window.SendWays.sendTakes(send, 'files') ? host.prepare() : null;
    var room = send.room - send.pages.length;
    /** @type {any[]} */ var pages = [];
    var left = 0;
    var chain = Promise.resolve();
    list.forEach(function (pic, i) {
      chain = chain.then(function () {
        if (pages.length >= room || typeof prepare !== 'function') {
          left++;
          return;
        }
        var ext = (/image\/(\w+)/.exec(pic.type) || [])[1] || 'bin';
        var f = new File([pic.bytes], 'picture-' + (i + 1) + '.' + ext, { type: pic.type });
        return Promise.resolve(prepare(f, { maxPages: 1 })).then(
          function (/** @type {any} */ res) {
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
      draft as saved. → Promise, once it is in (or after ten seconds). @param {any} send */
  function settled(send) {
    var D = window.WritingDrafts;
    var waited = 0;
    return new Promise(function (done) {
      (function look() {
        var d = D.draftOf(send);
        if (!(d && d.waiting) || waited >= 10000) return done(undefined);
        waited += 100;
        window.setTimeout(look, 100);
      })();
    });
  }

  /** Whether the student has writing for this piece that a Word file would take the place of: { yes, savedAt }.
      @param {any} S @param {any} send */
  function started(S, send) {
    var D = window.WritingDrafts;
    var w = { id: send.id, student: send.student, real: !!send.real, revision: !!send.revision };
    return settled(send).then(function () {
      var mine = D.draftOf(send);
      return D.fetch(S, w).then(function (/** @type {any} */ got) {
        var yes = got ? !!got.rev && window.WritingModel.charCount(got.doc) > 0 : !!(mine && mine.chars > 0);
        return { yes: yes, savedAt: (got && got.savedAt) || '' };
      });
    });
  }

  /** The writing kept as the piece's draft, against the draft's revision as it stands, once more if another
      device saved meanwhile. → Promise of true when kept. @param {any} S @param {any} send @param {any} host */
  function keep(S, send, host) {
    var D = window.WritingDrafts;
    var word = send.word;
    var w = { id: send.id, student: send.student, real: !!send.real, revision: !!send.revision, rev: 0 };
    var alive = function () {
      return host.state() === S;
    };
    var tries = 0;
    function attempt() {
      return settled(send).then(tryOnce);
    }
    function tryOnce() {
      return D.fetch(S, w).then(function (/** @type {any} */ got) {
        if (!got) return false;
        w.rev = got.fromSent ? 0 : got.rev;
        return D.save(S, w, word.doc, alive).then(function (/** @type {any} */ res) {
          if (res && res.ok === true) {
            D.remember({ id: w.id, student: w.student, doc: word.doc, rev: res.rev, dirty: false, saving: false });
            return true;
          }
          if (res && res.error === 'changed' && ++tries < 2) return attempt();
          return false;
        });
      });
    }
    return attempt();
  }
  /** Send a PDF, on Check Your Writing: the writing from the Word file goes (the draft is deleted), and the PDF
      chosen is added as pages instead. @param {any} send @param {any} host */
  function dropWriting(send, host) {
    var D = window.WritingDrafts;
    var S = host.state();
    var w = { id: send.id, student: send.student, real: !!send.real, revision: !!send.revision, rev: 0 };
    send.word = null;
    send.wordFile = null;
    send.step = 'check';
    return D.fetch(S, w).then(function (/** @type {any} */ got) {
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
      and nothing of the file stays on this device. @param {any} send */
  function handedIn(send) {
    var file = send.wordFile;
    send.wordFile = null;
    if (!file || !send.real || !send.submission || typeof StudentPage.askClass !== 'function') return Promise.resolve();
    if (window.SendWays && !window.SendWays.sendTakes(send, 'files')) return Promise.resolve(); // kept only where Files is ticked
    var ask = function (/** @type {string} */ route, /** @type {any} */ body) {
      return StudentPage.askClass(route, Object.assign({ submission_id: send.submission }, body), send.student);
    };
    return ask('original-start', { bytes: file.size })
      .then(function (/** @type {any} */ r) {
        if (!r || r.ok !== true || typeof r.upload_url !== 'string' || !/^https:\/\//.test(r.upload_url)) return null;
        return fetch(r.upload_url, {
          method: 'PUT',
          body: file,
          headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
        }).then(function (/** @type {any} */ res) {
          return res.ok ? ask('original-finish', {}) : null;
        });
      })
      .then(null, function () {
        return null;
      });
  }

  return { pictures: pictures, started: started, keep: keep, dropWriting: dropWriting, handedIn: handedIn };
})();
