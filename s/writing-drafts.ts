import type { StudentWriting, StudentPageState } from './student.ts';
import type { WritingDoc } from '../types/strict/L0-04'; // @ts-check
/* writing-drafts.ts — a student's Write Your Work drafts (W4; s/writing.ts, s/send-writing.ts).

   A draft lives on the server (the writing and writing-save routes, supabase/functions/student-submit/
   writing-routes.ts), or in Demo Mode in the page's state (S.demoWriting), which every sign-out replaces. This
   file asks for a draft, saves one against the revision it last had, and keeps, in memory only, what Check and
   Send's card shows of the writing on this device: the last draft seen, and whether a save of it is still going
   in. Nothing here is put in the device's storage; s/writing.ts empties it at every sign-out (clear).

   Writing already handed in is the student's only copy until it is a draft again: Replace hands in the draft in its
   place, and the server deletes what was replaced. keepSent makes it the draft before either Replace or Withdraw. */
/** A draft's piece: whose it is and which, and (for a save) the revision it last had. */
export interface DraftKey {
  id: string;
  student: string;
  real?: boolean;
  revision?: boolean;
  /** What takes the writing handed in away, for keepSent. Nothing does for new work. */
  going?: 'replace' | 'withdraw';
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
  const M = window.WritingModel;
  const StudentPage = window.StudentPage;
  // Until this day a draft begun after Replace started empty, without the writing handed in. One saved since holds it, or
  // the student took it out. Can go after June 2027.
  const STARTED_EMPTY_UNTIL = Date.parse('2027-01-04T00:00:00-08:00');
  const DEMO_MS = 250; // Demo Mode's save takes a moment, as the server's would
  let drafts: Record<string, DraftHeld> = {}; // 'student:piece' → { doc, rev, chars, waiting }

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
  function fetch(
    S: DraftState | null,
    w: DraftKey,
    refused?: (res: StudentRouteReply) => void,
  ): Promise<DraftSeen | null> {
    if (!w.real) {
      const kept = (S!.demoWriting || {})[keyOf(w)];
      const sample = w.revision && window.WritingReturned ? window.WritingReturned.demoOf(w.id) : null;
      const rec = S!.demoSent && S!.demoSent[w.id];
      const handed = sample ? sample.body : rec && rec.writing ? rec.writing.doc : null;
      const mine = kept
        ? { doc: kept.doc, rev: kept.rev, savedAt: kept.at || '' }
        : handed
          ? { doc: handed, rev: 0, fromSent: true }
          : { doc: M.empty(), rev: 0 };
      return Promise.resolve(Object.assign(mine, { comments: quoted(sample) }));
    }
    return StudentPage.askClass('writing', { assessment_id: w.id }, w.student).then(function (res) {
      if (!res || res.ok !== true) {
        if (res && refused) refused(res);
        return null;
      }
      const sent = Array.isArray(res.sent) && res.sent[0];
      // Revising: the comments given on the writing returned, beside the editor (W7).
      const comments = w.revision ? quoted(sent) : [];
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
    const plain = Array.from(M.plainText(sent.body as ModelDoc));
    return sent.comments
      .slice()
      .sort(function (a, b) {
        return a.start - b.start;
      })
      .map(function (c, i: number) {
        const q = plain.slice(c.start, c.end).join('').replace(/\s+/g, ' ').trim();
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
    const kept = S.demoWriting[keyOf(w)];
    if ((kept ? kept.rev : 0) !== w.rev) {
      return Promise.resolve({ ok: false, error: 'changed', draft: { body: kept.doc, rev: kept.rev } });
    }
    // A body of null deletes the draft, as the route does.
    const next = body === null ? null : { doc: body, rev: w.rev + 1, at: new Date().toISOString() };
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
    const w = { id: send.id, student: send.student, real: !!send.real, revision: !!send.revision };
    return fetch(S, w).then(function (got: Awaited<ReturnType<typeof fetch>>) {
      const mine = drafts[keyOf(w)];
      if (got && got.rev && !(mine && mine.waiting)) {
        drafts[keyOf(w)] = { doc: got.doc, rev: got.rev, chars: M.charCount(got.doc as ModelDoc), waiting: false };
      }
      return draftOf(send);
    });
  }

  const wordsIn = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);

  /** Whether a draft came from this writing and was changed since: a stretch of it is still there, or half its words.
      In doubt it did not, since a student can take a doubled line out but not bring a lost one back. */
  function cameFrom(draft: string, writing: string) {
    const stretches = writing.match(/[^]{20}/g) ?? [];
    if (draft.includes(writing) || stretches.some(part => draft.includes(part))) return true;
    const mine = wordsIn(draft);
    const its = [...wordsIn(writing)];
    return its.filter(word => mine.has(word)).length * 2 >= its.length;
  }

  /** The draft with the writing handed in put above it, when it holds none of it; null when it stands as it is. Withdraw
      leaves the student with the draft alone. At Replace only a draft from before STARTED_EMPTY_UNTIL can have missed the
      writing: a later one began with it. */
  function beside(got: DraftSeen, going: DraftKey['going']): WritingDoc | null {
    if (!got.sent || (going === 'replace' && !(Date.parse(got.savedAt || '') < STARTED_EMPTY_UNTIL))) return null;
    if (cameFrom(M.plainText(got.doc as ModelDoc), M.plainText(got.sent as ModelDoc))) return null;
    const typed = M.charCount(got.doc as ModelDoc) > 0 ? got.doc.blocks : [];
    return { v: 1, blocks: got.sent.blocks.concat(typed) } as WritingDoc;
  }

  /** What must be saved as the draft first, so nothing handed in is lost; null when nothing need be. Withdraw with no draft
      needs none: the server makes the writing the draft (writing_back, database/functions/student-typing.sql). */
  function toSave(got: DraftSeen, w: DraftKey) {
    if (got.fromSent) return w.going === 'replace' ? got.doc : null;
    // The student has had this draft on this page, the writing with it: what they took out stays out.
    if (w.going === 'replace' && draftOf(w)?.rev) return null;
    return w.going && !w.revision ? beside(got, w.going) : null;
  }

  /** The draft as the server has it, asked for; and, before Replace or Withdraw can take it away, the writing handed in made
      the draft. A draft begun since stands, and so do words here not saved yet. `alive` as for save; `refused` gets the
      server's answer when it says no. */
  function keepSent(
    S: DraftState | null,
    w: DraftKey,
    alive: () => boolean,
    refused?: (res: StudentRouteReply) => void,
  ): Promise<DraftNotKept> {
    const mine = draftOf(w);
    if (mine && (mine.waiting || mine.other)) return Promise.resolve('');
    const seen = (doc: WritingDoc, rev: number, saving: boolean) =>
      remember({ id: w.id, student: w.student, doc, rev, dirty: false, saving });
    return fetch(S, w, refused).then(function (got): DraftNotKept | Promise<DraftNotKept> {
      if (!got || !alive()) return 'unread';
      const doc = toSave(got, w);
      if (!doc) {
        if (!got.fromSent) seen(got.doc, got.rev, false);
        return '';
      }
      seen(doc, got.rev, true);
      return save(S!, { ...w, rev: got.rev }, doc, alive).then(function (res): DraftNotKept | Promise<DraftNotKept> {
        if (!alive()) return 'unsaved';
        if (res && res.ok === true) {
          seen(doc, res.rev!, false);
          return '';
        }
        delete drafts[keyOf(w)];
        if (res && res.error === 'changed') return keepSent(S, w, alive, refused);
        if (res && refused) refused(res);
        return 'unsaved';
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
