// @ts-check
/* send-word.js — a Word file chosen on Check and Send becomes writing (docs/plans/word-files-plan.md; the
   audio board's row "Word Files Become Writing", artboards 63 to 65).

   Wherever writing is taken (SendWriting.on), Choose a File and Add Page or File also take a Word file.
   shared/word-writing.js turns it into Write Your Work writing on this device, fetched the first time a
   Word file is chosen; the conversion sends nothing anywhere. Once the writing is in, the file itself is kept
   for the teacher to download (Colin, Dec 1 2026; handedIn below).

   - While it is read, a card with the file's name: "Turning it into writing on this device…".
   - Check Your Writing (send.step 'word'): what came across and what was left out, the writing on its
     sheet, Edit, and the send button naming what goes. The pictures in the file wait beside it as pages.
   - Edit or Send keeps the writing as the piece's draft (WritingDrafts.save: the writing-save route, or
     Demo Mode's drafts), puts the pictures after the photos already chosen, then opens the editor or
     sends as Write Your Work does. Back leaves everything as it was.
   - A file that can't become writing is a card with its name, what it is, the steps, and Choose Another
     File (artboard 65).

   send.js calls these at its own steps (this file and send-word-view.js load before it), handing in what it
   owns as `host`: { state(), prepare(), whenReady, pageOf, current, go, pieceOf, pick, addFiles }. */
window.SendWord = (function () {
  'use strict';
  var SW = window.SendWriting;
  var V = window.SendWordView;
  var StudentPage = /** @type {any} */ (window).StudentPage;
  var ACCEPT =
    ',.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.doc,application/msword,.pages';
  /** @type {Promise<void> | null} */ var fetching = null;

  /** What Choose a File adds for a piece that takes writing. @param {any} p */
  function accept(p) {
    return SW.on(p) ? ACCEPT : '';
  }

  /** The files chosen, the Word files apart from the rest, when the piece takes writing. @param {any[]} files @param {any} p */
  function split(files, p) {
    var WW = /** @type {any} */ (window).WordWriting;
    var isWord = function (/** @type {any} */ f) {
      return WW ? WW.isWordish(f) : /\.(docx|docm|dotx|dotm|doc|dot|pages)$/i.test(String((f && f.name) || ''));
    };
    if (!SW.on(p)) return { word: [], rest: files };
    return {
      word: files.filter(isWord),
      rest: files.filter(function (f) {
        return !isWord(f);
      }),
    };
  }

  /** The converter, fetched the first time a Word file is chosen. */
  function converter() {
    var w = /** @type {any} */ (window);
    if (w.WordWriting || typeof document === 'undefined') return Promise.resolve();
    if (fetching) return fetching;
    fetching = new Promise(function (done) {
      var el = document.createElement('script');
      el.src = '../shared/word-writing.js';
      el.onload = el.onerror = function () {
        fetching = null;
        done();
      };
      document.head.appendChild(el);
    });
    return fetching;
  }

  /* ── Choosing ────────────────────────────────────────────────── */

  /** Files chosen on Check and Send. With a Word file among them, where writing is taken: the photos go in
      first, then the Word file is read; → that Promise. Otherwise null, and send.js adds them as pages.
      @param {any} send @param {any[]} files @param {string} retake @param {any} host */
  function onFiles(send, files, retake, host) {
    send.wordCant = null;
    var p = host.pieceOf(send.id);
    var got = retake || !p ? { word: [] } : split(files, p);
    if (!got.word.length) return null;
    if (send.busy) return Promise.resolve();
    return host.addFiles(got.rest, -1).then(function () {
      if (host.current(send) && send.step === 'check') return choose(send, got.word, host);
    });
  }

  /** A Word file chosen: read into writing, then Check Your Writing, or the card saying why it can't. More
      than one Word file at once is one sentence. @param {any} send @param {any[]} files @param {any} host */
  function choose(send, files, host) {
    if (files.length > 1) {
      send.message = 'Choose one Word file at a time.';
      StudentPage.paint();
      return Promise.resolve();
    }
    var name = String(files[0].name || 'Word file');
    send.busy = true;
    send.reading = name;
    send.message = '';
    StudentPage.paint();
    return StudentPage.whileCurrent(read(send, files[0], host)).then(function (/** @type {any} */ res) {
      if (!res || !host.current(send)) return;
      send.busy = false;
      send.reading = '';
      if (!res.ok) {
        send.wordCant = { name: name, reason: res.reason };
        return StudentPage.paint('.sp-wd-cant');
      }
      var keys = ['doc', 'chars', 'words', 'pages', 'left', 'tracked', 'comments', 'replaces'];
      send.word = { name: name, file: files[0], saving: false, message: '' };
      keys.forEach(function (k) {
        send.word[k] = res[k];
      });
      send.step = 'word';
      StudentPage.paint('#sp-send-title');
    });
  }

  /** The file read into writing, its pictures made pages, and whether writing was started. @param {any} send
      @param {any} file @param {any} host */
  function read(send, file, host) {
    var w = /** @type {any} */ (window);
    var S = host.state();
    return Promise.all([converter(), host.whenReady()])
      .then(function () {
        return w.WordWriting ? w.WordWriting.convert(file) : { ok: false, reason: 'no_reader' };
      })
      .then(function (/** @type {any} */ res) {
        if (!res.ok || !host.current(send)) return res;
        return Promise.all([pictures(send, res.pictures, host), started(S, send)]).then(function (got) {
          return Object.assign(res, { pages: got[0].pages, left: got[0].left, replaces: got[1] });
        });
      });
  }

  /** The file's pictures as pages, while the send has room: {pages, left}. A picture the browser can't draw,
      or too small to read, is left out. @param {any} send @param {any[]} list @param {any} host */
  function pictures(send, list, host) {
    var prepare = host.prepare();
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

  /** Whether the student has started writing for this piece, which the Word file would take the place of. @param {any} S @param {any} send */
  function started(S, send) {
    var D = window.WritingDrafts;
    return settled(send).then(function () {
      var mine = D.draftOf(send);
      if (mine && mine.chars > 0) return true;
      var w = { id: send.id, student: send.student, real: !!send.real, revision: !!send.revision };
      return D.fetch(S, w).then(function (/** @type {any} */ got) {
        return !!(got && got.rev && window.WritingModel.charCount(got.doc) > 0);
      });
    });
  }

  /* ── Edit and Send ───────────────────────────────────────────── */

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
  /** Edit or Send pressed on Check Your Writing. @param {any} send @param {'edit' | 'send'} then @param {any} host */
  function use(send, then, host) {
    var word = send.word;
    if (!word || word.saving) return Promise.resolve();
    var S = host.state();
    word.saving = true;
    word.message = '';
    StudentPage.paint();
    return StudentPage.whileCurrent(keep(S, send, host)).then(function (kept) {
      if (!host.current(send) || send.word !== word) return;
      word.saving = false;
      if (!kept) {
        word.message = 'Your writing couldn’t be kept. Check your connection, then try again.';
        StudentPage.paint('.sp-wd-msg');
        return;
      }
      send.pages = send.pages.concat(word.pages);
      // The Word file goes with the send, to be kept for the teacher once the writing is in (handedIn).
      send.wordFile = word.file;
      send.word = null;
      send.step = 'check';
      if (then === 'edit') {
        StudentPage.paint();
        return /** @type {any} */ (window).Writing.open(send, host.pieceOf(send.id));
      }
      StudentPage.paint('#sp-send-title');
      return host.go();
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

  /** Back from Check Your Writing: nothing kept, the pictures not added. @param {any} send */
  function back(send) {
    if (!send.word || send.word.saving) return;
    send.word = null;
    send.step = 'check';
    StudentPage.paint('#sp-send-title');
  }

  /** @param {string} act @param {any} send @param {any} host → true when the press was this file's. */
  function press(act, send, host) {
    if (act === 'send-back' && send.step === 'word') return (back(send), true);
    if (act === 'word-edit') return (use(send, 'edit', host), true);
    if (act === 'word-send') return (use(send, 'send', host), true);
    return false;
  }

  /** Forget what this file held for a send (a new choice, a new send). @param {any} send */
  function clear(send) {
    if (!send) return;
    send.word = null;
    send.wordCant = null;
    send.reading = '';
  }

  return {
    ACCEPT: ACCEPT,
    accept: accept,
    split: split,
    onFiles: onFiles,
    choose: choose,
    press: press,
    handedIn: handedIn,
    clear: clear,
    busyHtml: V.busyHtml,
    /** @param {any} send @param {string} acceptAll @param {any} host */
    cantHtml: function (send, acceptAll, host) {
      return V.cantHtml(send, acceptAll, host.pick);
    },
    checkHtml: V.checkHtml,
    refusal: V.refusal,
  };
})();
