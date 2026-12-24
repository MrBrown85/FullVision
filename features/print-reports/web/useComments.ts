import { useState } from 'react';
import { engine, loadCommentEngine, readEngineState } from '../../../data-api/commentEngine.ts';
import type { CommentPlace } from '../../../data-api/commentSaved.ts';
import { readSavedComment, saveCommentChange } from '../../../data-api/commentSaved.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { ownSentences } from '../model/commentChange.ts';
import { WORDS } from '../model/labels.ts';
import type { Draft } from './commentDrafts.ts';
import { draftAt, keepDraft, placeKey, useDrafts } from './commentDrafts.ts';
import type { PrintReportsPage } from './usePrintReports.ts';

/** What comes after an answer: the next student, or the Print box. */
type After = (() => void) | null;

interface Open {
  readonly place: CommentPlace;
  /** Write Them opened it, so the next student without one is offered. */
  readonly isFromWrite: boolean;
  readonly after: After;
  /** What was already typed and not saved. Escape goes back to it. */
  readonly before: Draft | null;
  /** The comment as it was saved then. */
  readonly base: string;
}

interface Question {
  readonly place: CommentPlace;
  readonly why: string;
  readonly after: After;
}

export interface Comments {
  readonly editing: Open | null;
  readonly asking: Question | null;
  readonly savedOf: (id: StudentId) => string;
  readonly isApproved: (id: StudentId) => boolean;
  /** Null when there is nothing unsaved. */
  readonly draftOf: (id: StudentId) => string | null;
  readonly edit: (id: StudentId, isFromWrite?: boolean, after?: After) => void;
  /** Keeps what is in the editor, unsaved. */
  readonly type: (typed: string) => void;
  /** Closes the editor. Null drops what was typed since it opened. */
  readonly end: (typed: string | null, after?: After) => void;
  readonly save: (id: StudentId) => void;
  readonly discard: (id: StudentId) => void;
  readonly closeQuestion: () => void;
  /** Runs once nothing unsaved is left behind on the student on screen. */
  readonly before: (then: () => void) => void;
  /** False while a comment in this class and report has unsaved words: its student is shown, and asked about. */
  readonly mayPrint: () => boolean;
}

const placeOf = ({ classId, report }: PrintReportsPage, studentId: StudentId): CommentPlace => ({
  classId,
  studentId,
  report,
});
const savedAt = (page: PrintReportsPage, id: StudentId) => readSavedComment(placeOf(page, id)).words.trimEnd();

/** Saves the words as Write Comments does, with whose each sentence is, and answers with the way back. */
function saveWords(page: PrintReportsPage, id: StudentId, called: string, words: string) {
  const place = placeOf(page, id);
  const was = readSavedComment(place);
  const isHere = readEngineState() === 'here';
  const sentences = (text: string) => (isHere ? engine().CommentRealiser.sentences(text) : []);
  const record = {
    v: 1,
    sentences: [],
    name: called,
    ...was.record,
    ...(isHere && {
      teacher_text: ownSentences(was.record?.teacher_text ?? [], sentences(was.words), sentences(words)),
    }),
  };
  saveCommentChange(place, { words, record });
  return {
    words: `Saved ${called}’s comment`,
    stands: () => readSavedComment(place).words === words,
    // Its words, its record and its approval, as they were.
    takeBack: () =>
      void saveCommentChange(place, {
        words: was.words,
        approvedAt: was.approvedAt,
        record: was.record ?? { v: 1, sentences: [] },
      }),
  };
}

/** False when the comment has changed since the words were typed. */
function saveDraft(page: PrintReportsPage, id: StudentId, draft: Draft): boolean {
  if (savedAt(page, id) !== draft.base) return false;
  const called = page.students.find(student => student.id === id)?.shortName ?? '';
  page.remember(saveWords(page, id, called, draft.words), 'said once');
  return true;
}

/** One that is over a student's own report, in the report it was opened in. It closes when the page goes anywhere else, and
 * what was typed stays, unsaved. */
function useOver<T extends { readonly place: CommentPlace }>(page: PrintReportsPage) {
  const [at, setAt] = useState<T | null>(null);
  const { view, shown } = page;
  const isHere = at && view === 'one' && shown && placeKey(at.place) === placeKey(placeOf(page, shown.id));
  if (at && !isHere) setAt(null);
  return [isHere ? at : null, setAt] as const;
}

/** Shows a student's report, picking them too when others are. */
function goTo({ picks, pick, show }: PrintReportsPage, id: StudentId): void {
  if (picks && picks.length !== 1 && !picks.includes(id)) pick([...picks, id]);
  show(id);
}

type Ask = (studentId: StudentId, why: string, after: After) => void;

/** The editor. What is in it is kept from the first letter, so no way out of the page loses it. */
function useEditor(page: PrintReportsPage, ask: Ask) {
  const [editing, setEditing] = useOver<Open>(page);
  const type: Comments['type'] = typed => {
    if (!editing) return;
    const { place, before, base } = editing;
    const words = typed.trimEnd();
    const isSaved = words === savedAt(page, place.studentId);
    keepDraft(place, isSaved ? null : { words, base: before?.base ?? base });
  };
  const end: Comments['end'] = (typed, after = null) => {
    setEditing(null);
    if (!editing) return;
    const { place, before } = editing;
    if (typed === null) return keepDraft(place, before);
    type(typed);
    const next = after ?? editing.after;
    if (draftAt(place)) ask(place.studentId, '', next);
    else next?.();
  };
  return { editing, setEditing, type, end };
}

/** The Teacher Comments changed where they print. Nothing prints until it is saved. */
export function useComments(page: PrintReportsPage): Comments {
  useDrafts();
  const [asking, setAsking] = useOver<Question>(page);
  const ask: Ask = (studentId, why, after) => {
    goTo(page, studentId);
    setAsking({ place: placeOf(page, studentId), why, after });
  };
  const { editing, setEditing, type, end } = useEditor(page, ask);
  const draftOf = (id: StudentId) => draftAt(placeOf(page, id));
  const answered = (id: StudentId) => {
    keepDraft(placeOf(page, id), null);
    setAsking(null);
    asking?.after?.();
  };
  return {
    editing,
    asking,
    savedOf: id => savedAt(page, id),
    isApproved: id => readSavedComment(placeOf(page, id)).approvedAt !== '',
    draftOf: id => draftOf(id)?.words ?? null,
    edit: (id, isFromWrite = false, after = null) => {
      loadCommentEngine().catch(reportError);
      goTo(page, id);
      setAsking(null);
      setEditing({ place: placeOf(page, id), isFromWrite, after, before: draftOf(id), base: savedAt(page, id) });
    },
    type,
    end,
    save: id => {
      const draft = draftOf(id);
      if (!draft || saveDraft(page, id, draft)) return answered(id);
      // Changed meanwhile in Write Comments: the question comes again, and counts what would change now.
      keepDraft(placeOf(page, id), { ...draft, base: savedAt(page, id) });
      return ask(id, '', asking?.after ?? null);
    },
    discard: answered,
    closeQuestion: () => setAsking(null),
    ...leaving(page, ask),
  };
}

/** Nothing unsaved is walked away from, or left out of what prints, without a question. */
function leaving(page: PrintReportsPage, ask: Ask): Pick<Comments, 'before' | 'mayPrint'> {
  const isWaiting = (id: StudentId) => draftAt(placeOf(page, id)) !== null;
  return {
    before: next => {
      const id = page.view === 'one' ? page.shown?.id : undefined;
      if (id && isWaiting(id)) ask(id, '', next);
      else next();
    },
    mayPrint: () => {
      const waiting = page.students.find(({ id }) => isWaiting(id));
      if (waiting) ask(waiting.id, WORDS.beforePrinting, null);
      return !waiting;
    },
  };
}
