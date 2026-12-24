// Saving the form: what it asks first, what it writes and what it says after.
import type { Edit } from '../../../data-api/assessmentEdit.ts';
import { editedPiece, saveEdit } from '../../../data-api/assessmentEdit.ts';
import { storedPiece } from '../../../data-api/assessmentFields.ts';
import type { Move } from '../../../data-api/gradeMoves.ts';
import { movesOf } from '../../../data-api/gradeMoves.ts';
import { saveHandouts } from '../../../data-api/handouts.ts';
import type { ChangeId, ClassId } from '../../../data-api/ids.ts';
import { createAssessment } from '../../../data-api/newAssessment.ts';
import { saveWorkAsked } from '../../../data-api/workAsked.ts';
import type { AssessmentDraft, Stop } from './draft.ts';
import { stopOf, workOf } from './draft.ts';
import type { AssessmentForm } from './form.ts';
import { withLink } from './handouts.ts';
import { LABELS } from './labels.ts';
import type { SaveQuestion } from './questions.ts';
import { gradeChanged, gradeQuestion } from './questions.ts';

/** The buttons at its foot. A Draft is only the teacher's until it is assigned. */
export type SaveAs = 'create' | 'draft' | 'another' | 'save' | 'assign';

const REFUSED = { 'not found': LABELS.notFound, 'not allowed': LABELS.notAllowed } as const;

/** Creates it, or says what stopped it. */
export function draftCreated(classId: ClassId, draft: AssessmentDraft, isDraft = false): Stop | null {
  const stop = stopOf(classId, draft);
  if (stop) return stop;
  const answer = createAssessment(classId, workOf(draft), { isDraft });
  return answer === 'created' ? null : { at: 'form', words: REFUSED[answer] };
}

const editOf = ({ editing, first, draft }: AssessmentForm, as: SaveAs): Edit | null =>
  editing && { id: editing.id, was: workOf(first), now: workOf(draft), assigns: as === 'assign' };

function movesIn(form: AssessmentForm, as: SaveAs): readonly Move[] {
  const edit = editOf(form, as);
  const before = edit && storedPiece(form.classId, edit.id);
  const after = edit && editedPiece(form.classId, edit);
  return before && after ? movesOf(form.classId, before, after) : [];
}

/** What to ask before it is saved, one after another. A No to any writes nothing at all. */
export function questionsBefore(form: AssessmentForm, as: SaveAs): readonly SaveQuestion[] {
  const question = gradeQuestion(form.first.title, movesIn(form, as));
  return question ? [question] : [];
}

export interface Saved {
  readonly stop: Stop | null;
  /** What it did to grades. '' for nothing. */
  readonly words: string;
  /** Takes back what moved grades, and not the rest of the save. */
  readonly undo: ChangeId | null;
  /** The names of any handouts that could not be kept, once the last has been tried. */
  readonly lost: Promise<readonly string[]>;
}

const NOTHING_LOST = Promise.resolve([]);
const stopped = (stop: Stop): Saved => ({ stop, words: '', undo: null, lost: NOTHING_LOST });

/** Saves it, once every question is answered. */
export function formSaved(form: AssessmentForm, as: SaveAs): Saved {
  const { classId, draft } = form;
  const edit = editOf(form, as);
  const id = edit?.id ?? draft.id;
  const keepHandouts = () => saveHandouts(classId, id, form.first.handouts.list, withLink(draft.handouts).list);
  if (!edit) {
    const stop = draftCreated(classId, draft, as === 'draft');
    if (stop) return stopped(stop);
    saveWorkAsked(classId, id, draft.work, draft.together.way, { way: null, due: '' });
    return { stop, words: '', undo: null, lost: keepHandouts() };
  }
  const words = gradeChanged(form.first.title, movesIn(form, as));
  const answer = saveEdit(classId, edit);
  if (answer.result !== 'saved') return stopped({ at: 'form', words: REFUSED[answer.result] });
  const was = { way: form.first.together.way, due: form.first.due };
  saveWorkAsked(classId, id, draft.work, draft.together.way, was);
  return { stop: null, words, undo: answer.undo, lost: keepHandouts() };
}
