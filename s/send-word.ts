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
import type { WordFail, WordOk } from '../shared/word-writing.ts';

/** What read answers: the file as writing with its pictures made pages, or why it is not writing. */
type WordRead = WordFail | (WordOk & { pages?: StudentSendPage[]; left?: number });

export const SendWord = (function () {
  'use strict';
  var SW = window.SendWriting;
  var V = window.SendWordView;
  var K = window.SendWordKeep;
  var StudentPage = window.StudentPage;
  var ACCEPT =
    ',.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.doc,application/msword,.pages';
  var fetching: Promise<void> | null = null;

  /** What Choose a File adds for a piece that takes writing.*/
  function accept(p: SvPiece) {
    return SW.on(p) ? ACCEPT : '';
  }

  /**
   * The files chosen, the Word files apart from the rest, when the piece takes writing.
   **/
  function split(files: File[], p: SvPiece) {
    var WW = window.WordWriting;
    var isWord = function (f: File) {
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
    var w = window;
    if (w.WordWriting || typeof document === 'undefined') return Promise.resolve();
    if (fetching) return fetching;
    // By import() with its literal path, so a build that follows imports finds it (es-modules-plan, slice 9). A
    // failure is let go, as the tag's onerror was: the caller reads window.WordWriting, and the next file tries again.
    fetching = import('../shared/word-writing.ts').then(
      () => void (fetching = null),
      () => void (fetching = null),
    );
    return fetching;
  }

  /* ── Choosing ────────────────────────────────────────────────── */

  /** Files chosen on Check and Send. With a Word file among them, where writing is taken: the photos go in
      first, then the Word file is read; → that Promise. On Check Your Writing, a PDF chosen with Send a PDF goes
      in place of the writing. Otherwise null, and send.js adds the files as pages.
     */
  function onFiles(send: StudentSendJob, files: File[], retake: string, host: StudentSendHost) {
    send.wordCant = null;
    var p = host.pieceOf(send.id);
    // A PowerPoint, Excel, Keynote or Numbers file is handed in as it is (s/send-kept.js).
    if (!retake && p && send.step !== 'word' && window.SendKept && window.SendKept.chosen(send, files, p)) {
      return Promise.resolve();
    }
    var got = retake || !p ? { word: [], rest: files } : split(files, p);
    if (send.step === 'word' && send.word) {
      if (got.word.length || !files.length || send.word.saving) return Promise.resolve();
      return K.dropWriting(send, host).then(function () {
        if (host.current(send)) return host.addFiles(got.rest, -1);
      });
    }
    if (!got.word.length) return null;
    if (send.busy) return Promise.resolve();
    return host.addFiles(got.rest, -1).then<void | boolean>(function () {
      if (host.current(send) && send.step === 'check') return choose(send, got.word, host);
    });
  }

  /** A Word file chosen: when the piece already has writing, Replace Your Writing? first (67); then it is
      opened. More than one Word file at once is one sentence.*/
  function choose(send: StudentSendJob, files: File[], host: StudentSendHost) {
    if (files.length > 1) {
      send.message = 'Choose one Word file at a time.';
      StudentPage.paint();
      return Promise.resolve();
    }
    var file = files[0];
    var name = String(file.name || 'Word file');
    send.busy = true;
    send.reading = name;
    send.message = '';
    StudentPage.paint();
    return StudentPage.whileCurrent(K.started(host.state(), send)).then(function (had) {
      if (!host.current(send)) return;
      if (!had.yes) return open(send, file, host);
      send.busy = false;
      send.reading = '';
      send.wordAsk = { file: file, name: name, savedAt: had.savedAt };
      StudentPage.paint('#sp-wd-ask-title');
    });
  }

  /**
   * Replace It, or Keep What I Have.
   **/
  function answer(send: StudentSendJob, yes: boolean, host: StudentSendHost) {
    var ask = send.wordAsk;
    send.wordAsk = null;
    if (ask && yes) return open(send, ask.file, host);
    StudentPage.paint('[data-act="writing-open"]');
  }

  /** The Word file opened into writing (or the card saying why it can't), then kept at once as the piece's
      draft, so Check Your Writing says Saved.*/
  function open(send: StudentSendJob, file: File, host: StudentSendHost) {
    var name = String(file.name || 'Word file');
    send.busy = true;
    send.reading = name;
    StudentPage.paint();
    return StudentPage.whileCurrent(read(send, file, host)).then<void | boolean>(function (res: WordRead) {
      if (!res || !host.current(send)) return;
      send.busy = false;
      send.reading = '';
      if (!res.ok) {
        // The file stays with its card: a Pages or .doc file can be sent as it is (s/send-kept.js, keepFile).
        send.wordCant = { name: name, reason: res.reason, file: file };
        return StudentPage.paint('.sp-wd-cant');
      }
      var keys = ['doc', 'chars', 'words', 'pages', 'left', 'tracked', 'comments', 'highlight', 'notes', 'equations'];
      var word = { name: name, file: file, saving: true, saved: false, message: '' } as StudentSendWord;
      keys.forEach(function (k) {
        (word as StudentSendWord & Record<string, unknown>)[k] = res[k as keyof typeof res];
      });
      send.word = word;
      send.step = 'word';
      StudentPage.paint('#sp-send-title');
      return saveWord(send, host);
    });
  }

  /**
   * The writing kept as the draft: Saving…, then Saved, or Not Saved and a sentence.
   **/
  function saveWord(send: StudentSendJob, host: StudentSendHost) {
    var word = send.word;
    word!.saving = true;
    word!.message = '';
    return StudentPage.whileCurrent(K.keep(host.state(), send, host)).then(function (kept: boolean | undefined) {
      if (!host.current(send) || send.word !== word) return false;
      word!.saving = false;
      word!.saved = !!kept;
      // Back was pressed while it went in: go back now.
      if (word!.backAfter) return (back(send), !!kept);
      if (!kept) word!.message = 'Your writing couldn’t be kept. Check your connection, then try again.';
      StudentPage.paint(kept ? undefined : '.sp-wd-msg');
      return !!kept;
    });
  }

  /**
   * The file read into writing and its pictures made pages.
   **/
  function read(send: StudentSendJob, file: File, host: StudentSendHost) {
    var w = window;
    return Promise.all([converter(), host.whenReady()])
      .then(function () {
        return w.WordWriting ? w.WordWriting.convert(file) : { ok: false as const, reason: 'no_reader' };
      })
      .then(function (res: WordFail | WordOk): WordRead | Promise<WordRead> {
        if (!res.ok || !host.current(send)) return res;
        return K.pictures(send, res.pictures, host).then(function (got) {
          return Object.assign(res, { pages: got.pages, left: got.left });
        });
      });
  }

  /* ── Edit and Send ───────────────────────────────────────────── */

  /** Edit or Send pressed on Check Your Writing: kept first if it was not, then the editor or the send.
   */
  function use(send: StudentSendJob, then: 'edit' | 'send', host: StudentSendHost) {
    var word = send.word;
    if (!word || word.saving) return Promise.resolve();
    return (word.saved ? Promise.resolve(true) : saveWord(send, host)).then(function (kept: boolean | undefined) {
      if (!kept || !host.current(send) || send.word !== word) return;
      settle(send, word!);
      if (then === 'edit') {
        StudentPage.paint();
        const piece = host.pieceOf(send.id);
        if (!piece) return; // it has left the page: nothing to edit
        return window.Writing.open(send, piece);
      }
      StudentPage.paint('#sp-send-title');
      return host.go();
    });
  }

  /** The writing kept: its pictures join the pages, and the Word file goes with the send, to be kept for the
      teacher once the writing is in (handedIn).*/
  function settle(send: StudentSendJob, word: StudentSendWord) {
    send.pages = send.pages.concat(word.pages);
    send.wordFile = word.file;
    send.word = null;
    send.step = 'check';
  }

  /** Back from Check Your Writing: the writing stays as it was saved, with its pictures; if it was not saved,
      nothing is kept.*/
  function back(send: StudentSendJob) {
    var word = send.word;
    if (!word) return;
    if (word.saving) {
      word.backAfter = true;
      return;
    }
    if (word.saved) settle(send, word);
    else send.word = null;
    send.step = 'check';
    StudentPage.paint('#sp-send-title');
  }

  /**
   *@param host → true when the press was this file's.
   */
  function press(act: string, send: StudentSendJob, host: StudentSendHost) {
    if (window.SendKept && window.SendKept.press(act, send, host)) return true;
    var from = /^word-from-(docs|word|pages)$/.exec(act);
    if (from) {
      send.wordFrom = from[1];
      return (StudentPage.paint('#sp-wd-from-title'), true);
    }
    if (act === 'word-help') {
      send.wordFrom = 'docs';
      return (StudentPage.paint('#sp-wd-from-title'), true);
    }
    if (act === 'word-from-close') {
      send.wordFrom = null;
      return (StudentPage.paint('.sp-wd-help'), true);
    }
    if (act === 'word-paste') {
      send.wordFrom = null;
      send.wordCant = null;
      var writing = window.Writing;
      const gone = host.pieceOf(send.id);
      if (gone) writing.open(send, gone);
      else StudentPage.paint(); // it has left the page: nothing to open
      return true;
    }
    if (act === 'word-replace' || act === 'word-keep') return (answer(send, act === 'word-replace', host), true);
    if (act === 'send-back' && send.step === 'word') return (back(send), true);
    if (act === 'word-edit') return (use(send, 'edit', host), true);
    if (act === 'word-send') return (use(send, 'send', host), true);
    return false;
  }

  /** Forget what this file held for a send (a new choice, a new send).*/
  function clear(send: StudentSendJob) {
    if (!send) return;
    send.word = null;
    send.wordCant = null;
    send.wordAsk = null;
    send.wordFrom = null;
    send.reading = '';
  }

  return {
    ACCEPT: ACCEPT,
    accept: accept,
    split: split,
    onFiles: onFiles,
    choose: choose,
    press: press,
    handedIn: K.handedIn,
    clear: clear,
    busyHtml: V.busyHtml,
    /** The line under the ways in.*/
    hintHtml: function (words: string) {
      return V.hintHtml(words);
    },
    /** The Help button in the header, where writing is taken.*/
    helpHtml: function (p: SvPiece) {
      return V.helpHtml(SW.on(p));
    },
    extrasHtml: function (send: StudentSendJob, acceptAll: string, host: StudentSendHost) {
      return V.extrasHtml(send, acceptAll, host.pick);
    },
    checkHtml: function (send: StudentSendJob | null, at: { late: boolean; head: Function; pick: Function }) {
      return V.checkHtml(send!, at, at.pick);
    },
    refusal: V.refusal,
  };
})();

window.SendWord = SendWord; // bridge until the classic files that read it import it
