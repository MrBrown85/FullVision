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
   question: Keep This Version or Use Other Version. Demo Mode keeps drafts in
   the page's state, which every sign-out replaces. Nothing is sent anywhere.

   The page's root is drawn whole on every paint (StudentPage.paint), so the
   sheet is one element kept here and put back into its place each time,
   with the caret where it was; the status, the count and the toolbar's
   pressed marks change in place, without a paint. */
import { BuildFlags } from '../shared/build-flags.ts';
import { workHeld } from './held-work.ts';
import type { StudentWriting } from './student.ts';

(function () {
  'use strict';
  const M = window.WritingModel;
  const E = window.WritingEdit;
  const V = window.WritingView;
  const D = window.WritingDrafts;
  const StudentPage = window.StudentPage;
  const IDLE_MS = 1500; // a save this long after typing stops
  const MOST_MS = 5000; // and at least this often while it goes on
  const RETRY_MS = 5000;

  let S = null as AssignmentsUiState | null;
  let root: HTMLElement | null = null;
  let sheet: HTMLElement | null = null; // the page, kept across paints
  let at: import('./writing-edit.ts').WritingPoint | null = null; // the caret, as WritingEdit.caret gives it
  let timer = 0;
  let firstUnsaved = 0;

  function on() {
    return typeof BuildFlags !== 'undefined' && BuildFlags.on('studentWriting');
  }

  /* ── Opening and leaving ─────────────────────────────────────── */

  /** The editor for piece `p` of the send on screen. */
  function open(send: StudentSendJob, p: SvPiece) {
    if (!on() || !S || !send) return;
    S.writing = D.blank({ id: send.id, student: send.student, real: !!send.real, revision: !!send.revision });
    S.writing.title = p.title || '';
    sheet = null;
    at = null;
    S.screen = 'writing';
    StudentPage.paint('#sp-wr-title');
    load(S.writing);
  }

  /** The draft from the server (or Demo Mode's), into the editor.*/
  function load(w: StudentWriting) {
    return D.fetch(S, w).then(function (got) {
      if (!current(w)) return;
      if (!got) {
        w.status = 'unsaved';
        w.message = 'The writing did not load. Check the internet connection, then try again.';
      } else {
        w.doc = got.doc;
        w.rev = got.rev;
        w.comments = got.comments || []; // revising: the teacher's comments, beside the editor (W7)
        w.savedText = got.rev ? JSON.stringify(got.doc) : JSON.stringify(M.empty());
        w.status = 'saved';
        if (D.draftOf(w)?.other) Object.assign(w, D.draftOf(w), { dirty: true, status: 'unsaved' });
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

  function current(w: StudentWriting | undefined | null) {
    return !!S && S.writing === w && S.screen === 'writing';
  }

  function back() {
    const w = lastWords();
    if (!w) return;
    D.remember(w);
    S!.writing = null;
    sheet = null;
    S!.screen = 'send';
    StudentPage.paint('[data-act="writing-open"]');
  }

  /* ── Saving ──────────────────────────────────────────────────── */

  /** The page read into the writing, if it is on screen.*/
  function takeFromPage(w: StudentWriting) {
    if (sheet && current(w)) w.doc = E.read(sheet);
  }

  /** The editor is closing: what is unsaved goes to the server first. */
  function lastWords() {
    const w = S && S.writing;
    if (w) takeFromPage(w);
    if (w && w.dirty) save(w);
    return w;
  }

  function schedule(w: StudentWriting) {
    const now = Date.now();
    if (!firstUnsaved) firstUnsaved = now;
    clearTimeout(timer);
    const wait = Math.max(0, Math.min(IDLE_MS, firstUnsaved + MOST_MS - now));
    timer = window.setTimeout(function () {
      save(w);
    }, wait);
  }

  /** The draft to the server against the revision it last answered.*/
  function save(w: StudentWriting): Promise<void> | void {
    clearTimeout(timer);
    firstUnsaved = 0;
    takeFromPage(w);
    const text = JSON.stringify(w.doc);
    if (text === w.savedText) {
      w.dirty = false;
      return status(w, w.saving ? 'saving' : 'saved');
    }
    if (w.saving) return; // the answer to the save out sends this one
    w.saving = true;
    w.dirty = false;
    status(w, 'saving');
    const body = w.doc;
    const mine = S;
    return D.save(S!, w, body, function () {
      return S === mine;
    }).then(function (res) {
      w.saving = false;
      if (res && res.ok === true) {
        w.rev = res.deleted ? 0 : res.rev!;
        w.savedText = text;
        if (!current(w)) {
          // Saved after the student went back: Check and Send's card and its send button are drawn again.
          D.remember(w);
          if (S && S.screen === 'send') StudentPage.paintKeepingCaret();
        }
        if (w.dirty || JSON.stringify(w.doc) !== text) return save(w);
        return status(w, 'saved');
      }
      w.dirty = true;
      if (res && res.error === 'changed') return otherDevice(w, res.draft);
      status(w, 'unsaved');
      // Gone offline, too many saves, the server's trouble: it keeps trying. Signed out or closed: it stops.
      const later = res && res.error === 'too_many' && res.retry_after_s ? res.retry_after_s * 1000 : RETRY_MS;
      if (!res || ['network', 'too_many', 'server'].indexOf(res.error as string) >= 0 || !res.error) {
        timer = window.setTimeout(function () {
          if (S && (S.writing === w || D.draftOf(w))) save(w);
        }, later);
      } else if (/^(signed_out|card_stopped|card_expired|closed)$/.test(res.error || '')) {
        StudentPage.sessionRefused?.(res);
        if (current(w) && S!.send) say(S!.send.message);
      }
    });
  }

  /** Another device saved first. Nothing unsaved here: theirs is taken. Otherwise, the question. */
  function otherDevice(
    w: StudentWriting,
    draft: { body: import('../types/strict/L0-04').WritingDoc; rev: number } | null | undefined,
  ) {
    const theirs = draft ? { doc: draft.body, rev: draft.rev } : { doc: M.empty(), rev: 0 };
    if (JSON.stringify(w.doc) === w.savedText) return useOther(w, theirs);
    w.other = theirs;
    if (!current(w)) D.clash(w, theirs);
    status(w, 'unsaved');
    if (current(w)) StudentPage.paint('#sp-wr-ask-title');
  }

  function useOther(w: StudentWriting, theirs: { doc: import('../types/strict/L0-04').WritingDoc; rev: number }) {
    w.doc = theirs.doc;
    w.rev = theirs.rev;
    w.savedText = JSON.stringify(theirs.doc);
    w.other = null;
    w.dirty = false;
    if (sheet && current(w)) E.draw(sheet, w.doc, { line: 0, offset: 0 });
    if (current(w)) StudentPage.paint();
    status(w, 'saved');
  }

  /** The status, changed in place. */
  function status(w: StudentWriting, s: string) {
    w.status = s;
    const el = root && current(w) ? root.querySelector('.sp-wr-status') : null;
    if (el) el.textContent = V.statusWords(w);
  }
  /** The sheet put back in its place after a paint, with the caret where it was. */
  function drawn(el: HTMLElement, state: StudentPageState) {
    const w = state.writing;
    const slot = state.screen === 'writing' && w ? el.querySelector('.sp-wr-slot') : null;
    if (!slot) return;
    const fresh = !sheet;
    if (fresh) {
      sheet = el.ownerDocument.createElement('div');
      sheet.className = 'sp-wr-sheet';
      sheet.setAttribute('contenteditable', 'true');
      sheet.setAttribute('role', 'textbox');
      sheet.setAttribute('aria-multiline', 'true');
      sheet.setAttribute('aria-label', 'Your writing');
      sheet.setAttribute('spellcheck', 'true');
      E.draw(sheet, w!.doc, { line: 0, offset: 0 });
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
    const had = !fresh && at;
    slot.replaceWith(sheet!);
    if (had && el.ownerDocument.activeElement !== sheet && !w!.other) {
      sheet!.focus({ preventScroll: true });
      E.place(sheet!, at);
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
    root.querySelectorAll('.sp-wr-tool[aria-pressed]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(E.marked(sheet!, b.getAttribute('data-tool')!)));
    });
  }

  /* ── Typing, pasting, the toolbar ────────────────────────────── */

  /** Something changed on the page.*/
  function changed(w: StudentWriting) {
    w.dirty = true;
    w.message = '';
    const msg = root && root.querySelector('.sp-wr-msg');
    if (msg) msg.textContent = '';
    if (E.roughCount(sheet!) >= V.SHOW_COUNT - 1000) {
      w.doc = E.read(sheet!);
      const c = root && root.querySelector('.sp-wr-count');
      if (c) c.textContent = V.countWords(w);
    }
    schedule(w);
  }

  function say(words: string) {
    const w = S && S.writing;
    if (!w) return;
    w.message = words;
    const msg = root && root.querySelector('.sp-wr-msg');
    if (msg) msg.textContent = words;
  }

  function tool(t: string) {
    const w = S && S.writing;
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
      const c = E.caret(sheet);
      if (c) at = c;
      pressed();
    });
    // A press on the toolbar keeps the caret in the page.
    document.addEventListener('mousedown', function (e) {
      const t = e.target as HTMLElement | null;
      if (t && t.closest && t.closest('.sp-wr-tool')) e.preventDefault();
    });
    document.addEventListener('visibilitychange', function () {
      const w = S && S.writing;
      if (!w || w.status === 'opening') return;
      if (document.visibilityState === 'hidden') {
        if (w.dirty) save(w);
      } else if (w.real && !w.dirty && !w.saving && !w.other) {
        // Back to this tab: a draft saved on another device meanwhile is taken.
        D.fetch(S, w).then(function (got) {
          if (got && current(w) && got.rev > w!.rev && !w!.dirty && !w!.saving) useOther(w!, got);
        });
      }
    });
    // Done: before app.js signs out and the editor empties (a capturing listener runs ahead of the page's own).
    document.addEventListener(
      'click',
      function (e) {
        const t = e.target as HTMLElement | null;
        if (t && t.closest && t.closest('[data-act="card-done"]')) lastWords();
      },
      true,
    );
    window.addEventListener('online', function () {
      const w = S && S.writing;
      if (w && w.status === 'unsaved' && !w.other) save(w);
    });
  }

  /** Signed in again, after the server had ended the sign-in: the words it wouldn't take then go now. */
  function signedInAgain() {
    const w = S && S.writing;
    if (w && w.status === 'unsaved' && !w.other) {
      say('');
      save(w);
    }
    D.unsaved().forEach(function (d) {
      if (!w || D.keyOf(w) !== D.keyOf(d))
        save(Object.assign(D.blank({ ...d, real: true, revision: false }), d, { savedText: '' }));
    });
  }

  /* ── Presses ─────────────────────────────────────────────────── */

  function onClick(act: string, el: HTMLElement) {
    if (!S) return;
    if (act === 'writing-open' && S.screen === 'send' && S.send) return window.SendWriting.open(S.send);
    const w = S.writing;
    if (S.screen !== 'writing' || !w) return;
    if (act === 'writing-back') return back();
    if (act === 'writing-tool') return tool(el.getAttribute('data-tool') || '');
    if (act === 'writing-keep' && w.other) {
      // Keep This Version: saved again over the other device's, against its revision.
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

  window.Writing = {
    open: open,
    lastWords: lastWords,
    signedInAgain: signedInAgain,
    repaintSend: function (send: StudentSendJob) {
      if (S && S.send === send && S.screen === 'send') StudentPage.paintKeepingCaret();
    },
    on: on,
    draftOf: D.draftOf,
    sent: function (send: StudentSendJob) {
      D.sent(S, send);
    },
    prefetch: function (send: StudentSendJob) {
      return on() ? D.prefetch(S, send) : Promise.resolve(null);
    },
  };

  StudentPage.addScreens({
    file: 'writing',
    render: { writing: V.render },
    click: onClick,
    drawn: drawn,
    share: function (state, el) {
      // A new state is a sign-out (Log Out, another tab, another card): nothing of the writing stays on this device.
      if (state !== S) {
        clearTimeout(timer);
        firstUnsaved = 0;
        sheet = null;
        at = null;
        if (!workHeld()) D.clear();
      }
      S = state;
      root = el;
    },
  });
})();
