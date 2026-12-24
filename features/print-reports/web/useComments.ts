import { useState } from 'react';
import { engine, loadCommentEngine, readEngineState } from '../../../data-api/commentEngine.ts';
import type { CommentPlace } from '../../../data-api/commentSaved.ts';
import { readSavedComment, saveCommentChange } from '../../../data-api/commentSaved.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { useUnsaved } from '../../../data-api/useDoor.ts';
import { ownSentences } from '../model/commentChange.ts';
import { WORDS } from '../model/labels.ts';
import type { PrintReportsPage } from './usePrintReports.ts';

/** Words changed on the page and not saved. `base`: the comment as it was saved when they were typed. */
interface Draft {
  readonly words: string;
  readonly base: string;
}

/** What comes after an answer: the next student, or the Print box. */
type After = (() => void) | null;

interface Open {
  readonly studentId: StudentId;
  /** Write Them opened it, so the next student without one is offered. */
  readonly isFromWrite: boolean;
  readonly after: After;
}

interface Question {
  readonly studentId: StudentId;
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
const keyOf = (page: PrintReportsPage, id: StudentId) => `${page.classId}|${page.report}|${id}`;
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

/** Only over their own report. */
const onScreen = <T extends { readonly studentId: StudentId }>({ view, shown }: PrintReportsPage, at: T | null) =>
  view === 'one' && at?.studentId === shown?.id ? at : null;

/** False when the comment has changed since the words were typed. */
function saveDraft(page: PrintReportsPage, id: StudentId, draft: Draft): boolean {
  if (savedAt(page, id) !== draft.base) return false;
  const called = page.students.find(student => student.id === id)?.shortName ?? '';
  page.remember(saveWords(page, id, called, draft.words), 'said once');
  return true;
}

/** The words not saved yet, by class, report and student: another class or report never sees them. */
function useDrafts(page: PrintReportsPage) {
  const [drafts, setDrafts] = useState<ReadonlyMap<string, Draft>>(new Map());
  const put = (id: StudentId, draft: Draft | null) => {
    const next = new Map(drafts);
    if (draft) next.set(keyOf(page, id), draft);
    else next.delete(keyOf(page, id));
    setDrafts(next);
  };
  return { drafts, put };
}

/** The Teacher Comments changed where they print. Nothing prints until it is saved. */
export function useComments(page: PrintReportsPage): Comments {
  const { drafts, put } = useDrafts(page);
  const [editing, setEditing] = useState<Open | null>(null);
  const [asking, setAsking] = useState<Question | null>(null);
  useUnsaved('report-comment', drafts.size > 0 || editing !== null);

  const ask = (studentId: StudentId, why: string, after: After) => {
    page.show(studentId);
    setAsking({ studentId, why, after });
  };
  const answered = (id: StudentId) => {
    put(id, null);
    setAsking(null);
    asking?.after?.();
  };
  const edit: Comments['edit'] = (studentId, isFromWrite = false, after = null) => {
    loadCommentEngine().catch(reportError);
    page.show(studentId);
    setAsking(null);
    setEditing({ studentId, isFromWrite, after });
  };
  const end: Comments['end'] = (typed, after = null) => {
    setEditing(null);
    if (!editing || typed === null) return;
    const [{ studentId }, next] = [editing, after ?? editing.after];
    const [words, base] = [typed.trimEnd(), savedAt(page, studentId)];
    put(studentId, words === base ? null : { words, base });
    return words === base ? next?.() : ask(studentId, '', next);
  };
  return {
    editing: onScreen(page, editing),
    asking: onScreen(page, asking),
    savedOf: id => savedAt(page, id),
    isApproved: id => readSavedComment(placeOf(page, id)).approvedAt !== '',
    draftOf: id => drafts.get(keyOf(page, id))?.words ?? null,
    edit,
    end,
    save: id => {
      const draft = drafts.get(keyOf(page, id));
      if (!draft || saveDraft(page, id, draft)) return answered(id);
      // Changed meanwhile in Write Comments: the question comes again, and counts what would change now.
      put(id, { ...draft, base: savedAt(page, id) });
      return ask(id, '', asking?.after ?? null);
    },
    discard: answered,
    closeQuestion: () => setAsking(null),
    ...useLeaving(page, drafts, ask),
  };
}

/** Nothing unsaved is walked away from, or left out of what prints, without a question. */
function useLeaving(
  page: PrintReportsPage,
  drafts: ReadonlyMap<string, Draft>,
  ask: (studentId: StudentId, why: string, after: After) => void,
): Pick<Comments, 'before' | 'mayPrint'> {
  const waiting = page.students.find(({ id }) => drafts.has(keyOf(page, id)));
  return {
    before: next => {
      const id = page.view === 'one' ? page.shown?.id : undefined;
      if (id && drafts.has(keyOf(page, id))) ask(id, '', next);
      else next();
    },
    mayPrint: () => {
      if (waiting) ask(waiting.id, WORDS.beforePrinting, null);
      return !waiting;
    },
  };
}
