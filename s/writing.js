// @ts-check
/* writing.js — Write Your Work, the student's editor (W4;
   docs/plans/student-writing-plan.md, "The student: Write Your Work").
   Behind the build flag studentWriting (shared/build-flags.js) until W9.

   The editor fills the screen: ‹ back and the piece's title, a quiet Saved
   at the right; one toolbar (Bold, Italic, Underline | Heading, Smaller
   Heading | Bulleted List, Numbered List | Table); the page under it as a
   white sheet. writing-edit.js keeps the page in the rule's shape.

   Saved is the only status: Saving… while a save is out, Saved after, Not
   Saved when the connection is gone (it keeps trying). A draft is saved
   on the server (the writing-save route, supabase/functions/student-
   submit/writing-routes.ts) a moment after typing stops, and at most every
   few seconds while it goes on; it is never kept on the device, and every
   sign-out empties the editor. A draft changed on another device is taken
   here if this device has nothing unsaved; with unsaved words on both, one
   question: Keep This One or Use the Other One. Demo Mode keeps drafts in
   the page's state, which every sign-out replaces. Nothing is sent anywhere.

   The page's root is drawn whole on every paint (StudentPage.paint), so the
   sheet is one element kept here and put back into its place each time,
   with the caret where it was; the status, the count and the toolbar's
   pressed marks change in place, without a paint. */
import { BuildFlags } from '../shared/build-flags.js';

(function () {
  'use strict';
  var M = window.WritingModel;
  var E = window.WritingEdit;
  var V = window.WritingView;
  var D = window.WritingDrafts;
  var StudentPage = /** @type {any} */ (window).StudentPage;
  var IDLE_MS = 1500; // a save this long after typing stops
  var MOST_MS = 5000; // and at least this often while it goes on
  var RETRY_MS = 5000;
  var SHOW_COUNT = V.SHOW_COUNT;

  /** @type {any} */ var S = null;
  /** @type {any} */ var root = null;
  /** @type {any} */ var sheet = null; // the page, kept across paints
  /** @type {any} */ var at = null; // the caret, as WritingEdit.caret gives it
  var timer = 0;
  var firstUnsaved = 0;

  function on() {
    return typeof BuildFlags !== 'undefined' && BuildFlags.on('studentWriting');
  }

  /* ── Opening and leaving ─────────────────────────────────────── */

  /** The editor for piece `p` of the send on screen. @param {any} send @param {any} p */
  function open(send, p) {
    if (!on() || !S || !send) return;
    S.writing = {
      id: send.id,
      student: send.student,
      title: p.title || '',
      real: !!send.real,
      revision: !!send.revision,
      doc: M.empty(),
      rev: 0,
      savedText: JSON.stringify(M.empty()),
      status: 'opening', // opening | saved | saving | unsaved
      dirty: false,
      saving: false,
      other: null, // a newer draft from another device, while the question is up
      message: '',
    };
    sheet = null;
    at = null;
    S.screen = 'writing';
    StudentPage.paint('#sp-wr-title');
    load(S.writing);
  }

  /** The draft from the server (or Demo Mode's), into the editor. @param {any} w */
  function load(w) {
    return D.fetch(S, w).then(function (/** @type {import('../types/strict/L1-09').WritingFetched | null} */ got) {
      if (!current(w)) return;
      if (!got) {
        w.status = 'unsaved';
        w.message = 'Your writing didn’t open. Check your connection, then try again.';
      } else {
        w.doc = got.doc;
        w.rev = got.rev;
        w.comments = got.comments || []; // revising: the teacher's comments, beside the editor (W7)
        w.savedText = got.rev ? JSON.stringify(got.doc) : JSON.stringify(M.empty());
        w.status = 'saved';
        // A revision with no draft yet starts from the writing returned: unsaved until the first save.
        if (got.fromSent) {
          w.dirty = true;
          schedule(w);
        }
      }
      sheet = null;
      StudentPage.paint();
      focusSheet();
    });
  }

  /** @param {any} w */
  function current(w) {
    return !!S && S.writing === w && S.screen === 'writing';
  }

  function back() {
    var w = S.writing;
    if (!w) return;
    takeFromPage(w);
    if (w.dirty) save(w);
    D.remember(w);
    S.writing = null;
    sheet = null;
    S.screen = 'send';
    StudentPage.paint('[data-act="writing-open"]');
  }

  /* ── Saving ──────────────────────────────────────────────────── */

  /** The page read into the writing, if it is on screen. @param {any} w */
  function takeFromPage(w) {
    if (sheet && current(w)) w.doc = E.read(sheet);
  }

  /** @param {any} w */
  function schedule(w) {
    var now = Date.now();
    if (!firstUnsaved) firstUnsaved = now;
    clearTimeout(timer);
    var wait = Math.max(0, Math.min(IDLE_MS, firstUnsaved + MOST_MS - now));
    timer = window.setTimeout(function () {
      save(w);
    }, wait);
  }

  /** The draft to the server against the revision it last answered. @param {any} w */
  function save(w) {
    clearTimeout(timer);
    firstUnsaved = 0;
    takeFromPage(w);
    var text = JSON.stringify(w.doc);
    if (text === w.savedText) {
      w.dirty = false;
      return status(w, w.saving ? 'saving' : 'saved');
    }
    if (w.saving) return; // the answer to the save out sends this one
    w.saving = true;
    w.dirty = false;
    status(w, 'saving');
    var body = w.doc;
    var mine = S;
    return D.save(S, w, body, function () {
      return S === mine;
    }).then(function (/** @type {any} */ res) {
      w.saving = false;
      if (res && res.ok === true) {
        w.rev = res.deleted ? 0 : res.rev;
        w.savedText = text;
        if (!current(w)) {
          // Saved after the student went back: Check and Send's card and its send button are drawn again.
          D.remember(w);
          if (S && S.screen === 'send') StudentPage.paint();
        }
        if (w.dirty || JSON.stringify(w.doc) !== text) return save(w);
        return status(w, 'saved');
      }
      w.dirty = true;
      if (res && res.error === 'changed') return otherDevice(w, res.draft);
      status(w, 'unsaved');
      // Gone offline, too many saves, the server's trouble: it keeps trying. Signed out or closed: it stops.
      var later = res && res.error === 'too_many' && res.retry_after_s ? res.retry_after_s * 1000 : RETRY_MS;
      if (!res || ['network', 'too_many', 'server'].indexOf(res.error) >= 0 || !res.error) {
        timer = window.setTimeout(function () {
          if (S && (S.writing === w || D.draftOf(w))) save(w);
        }, later);
      }
    });
  }

  /** Another device saved first. Nothing unsaved here: theirs is taken. Otherwise, the question. @param {any} w @param {any} draft */
  function otherDevice(w, draft) {
    var theirs = draft ? { doc: draft.body, rev: draft.rev } : { doc: M.empty(), rev: 0 };
    if (JSON.stringify(w.doc) === w.savedText) return useOther(w, theirs);
    w.other = theirs;
    status(w, 'unsaved');
    if (current(w)) StudentPage.paint('#sp-wr-ask-title');
  }

  /** @param {any} w @param {any} theirs */
  function useOther(w, theirs) {
    w.doc = theirs.doc;
    w.rev = theirs.rev;
    w.savedText = JSON.stringify(theirs.doc);
    w.other = null;
    w.dirty = false;
    if (sheet && current(w)) E.draw(sheet, w.doc, { line: 0, offset: 0 });
    if (current(w)) StudentPage.paint();
    status(w, 'saved');
  }

  /** The status, changed in place. @param {any} w @param {string} s */
  function status(w, s) {
    w.status = s;
    var el = root && current(w) ? root.querySelector('.sp-wr-status') : null;
    if (el) el.textContent = V.statusWords(w);
  }
  /** The sheet put back in its place after a paint, with the caret where it was. @param {any} el @param {any} state */
  function drawn(el, state) {
    var w = state.writing;
    var slot = state.screen === 'writing' && w ? el.querySelector('.sp-wr-slot') : null;
    if (!slot) return;
    var fresh = !sheet;
    if (fresh) {
      sheet = el.ownerDocument.createElement('div');
      sheet.className = 'sp-wr-sheet';
      sheet.setAttribute('contenteditable', 'true');
      sheet.setAttribute('role', 'textbox');
      sheet.setAttribute('aria-multiline', 'true');
      sheet.setAttribute('aria-label', 'Your writing');
      sheet.setAttribute('spellcheck', 'true');
      E.draw(sheet, w.doc, { line: 0, offset: 0 });
      window.WritingKeys.listen(sheet, {
        writing: function () {
          return S && S.writing;
        },
        changed: changed,
        say: say,
        tool: tool,
      });
      // Enter makes a paragraph, never a <div>, in every browser.
      try {
        el.ownerDocument.execCommand('defaultParagraphSeparator', false, 'p');
      } catch (e) {
        /* the page reads a <div> as a paragraph too */
      }
    }
    var had = !fresh && at;
    slot.replaceWith(sheet);
    if (had && el.ownerDocument.activeElement !== sheet && !w.other) {
      sheet.focus({ preventScroll: true });
      E.place(sheet, at);
    }
    pressed();
  }

  function focusSheet() {
    if (!sheet || !S || !S.writing || S.writing.other) return;
    sheet.focus({ preventScroll: true });
    E.place(sheet, { line: 1e9, offset: 1e9 });
  }

  /** The toolbar's Bold, Italic and Underline pressed as the caret's text is. */
  function pressed() {
    if (!root || !sheet) return;
    root.querySelectorAll('.sp-wr-tool[aria-pressed]').forEach(function (/** @type {any} */ b) {
      b.setAttribute('aria-pressed', String(E.marked(sheet, b.getAttribute('data-tool'))));
    });
  }

  /* ── Typing, pasting, the toolbar ────────────────────────────── */

  /** Something changed on the page. @param {any} w */
  function changed(w) {
    w.dirty = true;
    w.message = '';
    var msg = root && root.querySelector('.sp-wr-msg');
    if (msg) msg.textContent = '';
    if (E.roughCount(sheet) >= SHOW_COUNT - 1000) {
      w.doc = E.read(sheet);
      var c = root && root.querySelector('.sp-wr-count');
      if (c) c.textContent = V.countWords(w);
    }
    schedule(w);
  }

  /** @param {string} words */
  function say(words) {
    var w = S && S.writing;
    if (!w) return;
    w.message = words;
    var msg = root && root.querySelector('.sp-wr-msg');
    if (msg) msg.textContent = words;
  }

  /** @param {string} t */
  function tool(t) {
    var w = S && S.writing;
    if (!w || !sheet) return;
    if (document.activeElement !== sheet) {
      sheet.focus({ preventScroll: true });
      if (at) E.place(sheet, at);
    }
    if (t === 'b' || t === 'i' || t === 'u') w.doc = E.toggleMark(sheet, t);
    else if (t === 'table') w.doc = E.addTable(sheet);
    else w.doc = E.toggleBlock(sheet, t);
    changed(w);
    pressed();
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('selectionchange', function () {
      if (!sheet || !S || S.screen !== 'writing') return;
      var c = E.caret(sheet);
      if (c) at = c;
      pressed();
    });
    // A press on the toolbar keeps the caret in the page.
    document.addEventListener('mousedown', function (e) {
      var t = /** @type {any} */ (e.target);
      if (t && t.closest && t.closest('.sp-wr-tool')) e.preventDefault();
    });
    document.addEventListener('visibilitychange', function () {
      var w = S && S.writing;
      if (!w || w.status === 'opening') return;
      if (document.visibilityState === 'hidden') {
        if (w.dirty) save(w);
      } else if (w.real && !w.dirty && !w.saving && !w.other) {
        // Back to this tab: a draft saved on another device meanwhile is taken.
        D.fetch(S, w).then(function (/** @type {import('../types/strict/L1-09').WritingFetched | null} */ got) {
          if (got && current(w) && got.rev > w.rev && !w.dirty && !w.saving) useOther(w, got);
        });
      }
    });
    // Done: what is unsaved goes first, before app.js signs out and the editor empties (a capturing listener
    // runs ahead of the page's own).
    document.addEventListener(
      'click',
      function (e) {
        var t = /** @type {any} */ (e.target);
        var w = S && S.writing;
        if (!w || !t || !t.closest || !t.closest('[data-act="card-done"]')) return;
        takeFromPage(w);
        if (w.dirty) save(w);
      },
      true,
    );
    window.addEventListener('online', function () {
      var w = S && S.writing;
      if (w && w.status === 'unsaved' && !w.other) save(w);
    });
  }

  /* ── Presses ─────────────────────────────────────────────────── */

  /** @param {string} act @param {any} el */
  function onClick(act, el) {
    if (!S) return;
    if (act === 'writing-open' && S.screen === 'send' && S.send) return window.SendWriting.open(S.send);
    var w = S.writing;
    if (S.screen !== 'writing' || !w) return;
    if (act === 'writing-back') return back();
    if (act === 'writing-tool') return tool(el.getAttribute('data-tool') || '');
    if (act === 'writing-keep' && w.other) {
      // Keep This One: saved again over the other device's, against its revision.
      w.rev = w.other.rev;
      w.other = null;
      StudentPage.paint();
      focusSheet();
      return save(w);
    }
    if (act === 'writing-other' && w.other) {
      useOther(w, w.other);
      return focusSheet();
    }
  }

  /** @type {any} */ (window).Writing = {
    open: open,
    repaintSend: function (/** @type {any} */ send) {
      if (S && S.send === send && S.screen === 'send') StudentPage.paint();
    },
    on: on,
    draftOf: D.draftOf,
    sent: function (/** @type {any} */ send) {
      D.sent(S, send);
    },
    prefetch: function (/** @type {any} */ send) {
      return on() ? D.prefetch(S, send) : Promise.resolve(null);
    },
  };

  StudentPage.addScreens({
    file: 'writing',
    render: { writing: V.render },
    click: onClick,
    drawn: drawn,
    share: function (/** @type {any} */ state, /** @type {any} */ el) {
      // A new state is a sign-out (Log Out, another tab, another card): the editor empties and
      // nothing of the last student's writing stays on this device.
      if (state !== S) {
        clearTimeout(timer);
        firstUnsaved = 0;
        sheet = null;
        at = null;
        D.clear();
      }
      S = state;
      root = el;
    },
  });
})();
