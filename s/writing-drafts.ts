import type { StudentWriting, StudentPageState } from './student.ts';
import type { WritingDoc } from '../types/strict/L0-04'; // @ts-check
/* writing-drafts.js — a student's Write Your Work drafts (W4; s/writing.js, s/send-writing.js).

   A draft lives on the server (the writing and writing-save routes, supabase/functions/student-submit/
   writing-routes.ts), or in Demo Mode in the page's state (S.demoWriting), which every sign-out replaces. This
   file asks for a draft, saves one against the revision it last had, and keeps, in memory only, what Check and
   Send's card shows of the writing on this device: the last draft seen, and whether a save of it is still going
   in. Nothing here is put in the device's storage; s/writing.js empties it at every sign-out (clear).

   Writing already handed in is the student's only copy until it is a draft again: Replace hands in the draft in its
   place, and the server deletes what was replaced. keepSent makes it the draft before either Replace or Withdraw. */
/** A draft's piece: whose it is and which, and (for a save) the revision it last had. */
export interface DraftKey {
  id: string;
  student: string;
  real?: boolean;
  revision?: boolean;
}
/** A comment on the writing returned, quoted: its number, the words it was pinned to, and what it says. */
export interface DraftQuote {
  n: number;
  quote: string;
  text: string;
}
/** A draft as `fetch` answers it. */
export interface DraftSeen {
  doc: WritingDoc;
  rev: number;
  savedAt?: string;
  fromSent?: boolean;
  comments: DraftQuote[];
  /** The writing handed in, beside a draft. */
  sent?: WritingDoc | null;
}
/** What keepSent answers: '' once the writing handed in is safe, or why it isn't yet. */
export type DraftNotKept = '' | 'unread' | 'unsaved';
/** What Check and Send's card shows of the writing on this device. */
export interface DraftHeld {
  doc: WritingDoc;
  rev: number;
  chars: number;
  waiting: boolean;
  /** Saved on another device since: the question is asked when the editor opens. */
  other?: { doc: WritingDoc; rev: number };
}
/** A piece of the page's state that holds Demo Mode's drafts. */
/** The writing model's own document type, a little narrower than WritingDoc (its marks are only ever true). */
type ModelDoc = Parameters<typeof WritingModel.plainText>[0];
type DraftState = Pick<StudentPageState, 'demoWriting'> & Partial<Pick<StudentPageState, 'demoSent'>>;

export const WritingDrafts = (function () {
  'use strict';
  var M = window.WritingModel;
  var StudentPage = window.StudentPage;
  // Until this day a draft begun after Replace started empty, without the writing handed in. One saved since holds it, or
  // the student took it out. This and beside() can go after June 2027.
  var STARTED_EMPTY_UNTIL = Date.parse('2027-01-04T00:00:00-08:00');
  var DEMO_MS = 250; // Demo Mode's save takes a moment, as the server's would
  var drafts: Record<string, DraftHeld> = {}; // 'student:piece' → { doc, rev, chars, waiting }

  /** @param w (a writing or a send: its student and piece) */
  function keyOf(w: DraftKey) {
    return w.student + ':' + w.id;
  }

  /** The editor's page for a piece, empty. */
  function blank(of: { id: string; student: string; real: boolean; revision: boolean }): StudentWriting {
    const doc = M.empty();
    // status: opening | saved | saving | unsaved. other: a newer draft from another device, while the question is up.
    const none = { title: '', message: '', rev: 0, dirty: false, saving: false, other: null };
    return { ...of, ...none, doc, savedText: JSON.stringify(doc), status: 'opening' };
  }

  /** {doc, rev, fromSent} for the piece, or null when the server could not be asked. With no draft yet it starts from
      the writing handed in or returned (fromSent).*/
  function fetch(S: DraftState | null, w: DraftKey): Promise<DraftSeen | null> {
    if (!w.real) {
      var kept = (S!.demoWriting || {})[keyOf(w)];
      var sample = w.revision && window.WritingReturned ? window.WritingReturned.demoOf(w.id) : null;
      var rec = S!.demoSent && S!.demoSent[w.id];
      var handed = sample ? sample.body : rec && rec.writing ? rec.writing.doc : null;
      var mine = kept
        ? { doc: kept.doc, rev: kept.rev, savedAt: kept.at || '' }
        : handed
          ? { doc: handed, rev: 0, fromSent: true }
          : { doc: M.empty(), rev: 0 };
      return Promise.resolve(Object.assign(mine, { comments: quoted(sample) }));
    }
    return StudentPage.askClass('writing', { assessment_id: w.id }, w.student).then(function (res) {
      if (!res || res.ok !== true) return null;
      var sent = Array.isArray(res.sent) && res.sent[0];
      // Revising: the comments given on the writing returned, beside the editor (W7).
      var comments = w.revision ? quoted(sent) : [];
      if (res.draft) {
        return {
          doc: res.draft.body,
          rev: res.draft.rev,
          comments: comments,
          savedAt: res.draft.saved_at || '',
          sent: (sent && sent.body) || null,
        };
      }
      if (sent && sent.body) return { doc: sent.body, rev: 0, fromSent: true, comments: comments };
      return { doc: M.empty(), rev: 0, comments: comments };
    });
  }

  /** The comments given on writing sent, each with the words it was pinned to: [{ n, quote, text }]. The words
      are quoted, not tinted, because the student's edits move them.*/
  function quoted(
    sent: { body?: WritingDoc; comments?: { start: number; end: number; text?: string }[] } | null | false | undefined,
  ): DraftQuote[] {
    if (!sent || !sent.body || !Array.isArray(sent.comments)) return [];
    var plain = Array.from(M.plainText(sent.body as ModelDoc));
    return sent.comments
      .slice()
      .sort(function (a, b) {
        return a.start - b.start;
      })
      .map(function (c, i: number) {
        var q = plain.slice(c.start, c.end).join('').replace(/\s+/g, ' ').trim();
        return { n: i + 1, quote: q.length > 120 ? q.slice(0, 119) + '…' : q, text: String(c.text || '') };
      });
  }

  /** A save against w.rev, to the server or to Demo Mode's drafts: the route's answer. `alive` says whether S
      is still the page's state (no sign-out since).*/
  function save(
    S: DraftState,
    w: DraftKey & { rev: number },
    body: WritingDoc | null,
    alive: () => boolean,
  ): Promise<StudentRouteReply> {
    if (w.real) {
      return StudentPage.askClass('writing-save', { assessment_id: w.id, body: body, base_rev: w.rev }, w.student);
    }
    S.demoWriting = S.demoWriting || {};
    var kept = S.demoWriting[keyOf(w)];
    if ((kept ? kept.rev : 0) !== w.rev) {
      return Promise.resolve({ ok: false, error: 'changed', draft: { body: kept.doc, rev: kept.rev } });
    }
    // A body of null deletes the draft, as the route does.
    var next = body === null ? null : { doc: body, rev: w.rev + 1, at: new Date().toISOString() };
    return new Promise<StudentRouteReply>(function (done) {
      window.setTimeout(function () {
        // Signed out meanwhile: the next student's state is not this one's.
        if (!alive()) return done({ ok: false, error: 'signed_out' });
        if (!next) {
          delete S.demoWriting![keyOf(w)];
          return done({ ok: true, rev: 0, deleted: true });
        }
        S.demoWriting![keyOf(w)] = next;
        done({ ok: true, rev: next.rev, chars: M.charCount(body as ModelDoc) });
      }, DEMO_MS);
    });
  }

  /** What Check and Send's card shows: the writing as it stands on this device.*/
  function remember(w: { id: string; student: string; doc: WritingDoc; rev: number; dirty: boolean; saving: boolean }) {
    drafts[keyOf(w)] = {
      doc: w.doc,
      rev: w.rev,
      chars: M.charCount(w.doc as ModelDoc),
      waiting: !!(w.dirty || w.saving),
    };
  }

  function draftOf(send: Pick<DraftKey, 'id' | 'student'>) {
    return send ? drafts[keyOf(send)] || null : null;
  }

  /** A save of words no longer on screen met a newer draft: both are kept, for the editor to ask about. */
  function clash(w: DraftKey, other: { doc: WritingDoc; rev: number }) {
    const mine = drafts[keyOf(w)];
    if (mine) mine.other = other;
  }

  /** The drafts whose last words the server hasn't taken. */
  function unsaved() {
    return Object.keys(drafts)
      .filter(key => drafts[key].waiting)
      .map(key => ({ student: key.split(':')[0], id: key.split(':')[1], doc: drafts[key].doc, rev: drafts[key].rev }));
  }

  /**
   * The draft for a send, asked for when Check and Send opens, so its card shows.
   **/
  function prefetch(S: AssignmentsUiState | null, send: DraftKey) {
    if (!send) return Promise.resolve(null);
    var w = { id: send.id, student: send.student, real: !!send.real, revision: !!send.revision };
    return fetch(S, w).then(function (got: Awaited<ReturnType<typeof fetch>>) {
      var mine = drafts[keyOf(w)];
      if (got && got.rev && !(mine && mine.waiting)) {
        drafts[keyOf(w)] = { doc: got.doc, rev: got.rev, chars: M.charCount(got.doc as ModelDoc), waiting: false };
      }
      return draftOf(send);
    });
  }

  /** A draft that started empty after Replace, with the writing handed in put above it; null when the draft stands. */
  function beside(got: DraftSeen): WritingDoc | null {
    if (!got.sent || !(Date.parse(got.savedAt || '') < STARTED_EMPTY_UNTIL)) return null;
    var draft = M.plainText(got.doc as ModelDoc);
    var pieces = M.plainText(got.sent as ModelDoc).match(/[^]{1,20}/g) || [];
    // Any whole piece of the writing in the draft: it came from the writing, and has been changed since.
    if (pieces.some((piece, i) => (i === 0 || piece.length === 20) && draft.includes(piece))) return null;
    var typed = M.charCount(got.doc as ModelDoc) > 0 ? got.doc.blocks : [];
    return { v: 1, blocks: got.sent.blocks.concat(typed) } as WritingDoc;
  }

  /** The writing handed in made the draft, before Replace or Withdraw can take it away. A draft begun since stands, and
      so do words here not saved yet. `alive` as for save. */
  function keepSent(S: DraftState | null, send: DraftKey, alive: () => boolean): Promise<DraftNotKept> {
    var w = { id: send.id, student: send.student, real: !!send.real, revision: !!send.revision, rev: 0 };
    var mine = draftOf(w);
    if (mine && (mine.waiting || mine.other)) return Promise.resolve('');
    return fetch(S, w).then(function (got): DraftNotKept | Promise<DraftNotKept> {
      if (!got || !alive()) return 'unread';
      var doc = got.fromSent ? got.doc : w.revision ? null : beside(got);
      if (!doc) {
        remember({ id: w.id, student: w.student, doc: got.doc, rev: got.rev, dirty: false, saving: false });
        return '';
      }
      var whole = doc;
      w.rev = got.rev;
      remember({ id: w.id, student: w.student, doc: whole, rev: w.rev, dirty: false, saving: true });
      return save(S!, w, whole, alive).then(function (res): DraftNotKept | Promise<DraftNotKept> {
        if (!alive()) return 'unsaved';
        if (res && res.ok === true) {
          remember({ id: w.id, student: w.student, doc: whole, rev: res.rev!, dirty: false, saving: false });
          return '';
        }
        delete drafts[keyOf(w)];
        return res && res.error === 'changed' ? keepSent(S, send, alive) : 'unsaved';
      });
    });
  }

  /**
   * Sent: the draft is the server's now (or Demo Mode's sent work).
   **/
  function sent(S: DraftState | null, send: StudentSendJob) {
    delete drafts[keyOf(send)];
    if (S && S.demoWriting) delete S.demoWriting[keyOf(send)];
  }

  function clear() {
    drafts = {};
  }

  return {
    keyOf: keyOf,
    blank: blank,
    fetch: fetch,
    save: save,
    remember: remember,
    draftOf: draftOf,
    clash: clash,
    unsaved: unsaved,
    prefetch: prefetch,
    keepSent: keepSent,
    sent: sent,
    clear: clear,
  };
})();

window.WritingDrafts = WritingDrafts; // bridge until the classic files that read it import it
