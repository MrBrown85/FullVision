// Saving the form: what it asks first, what it writes and what it says after.
import type { Edit } from '../../../data-api/assessmentEdit.ts';
import { editedPiece, saveEdit } from '../../../data-api/assessmentEdit.ts';
import { storedPiece } from '../../../data-api/assessmentFields.ts';
import type { AlsoNew } from '../../../data-api/newAssessment.ts';
import { createAssessment } from '../../../data-api/newAssessment.ts';
import { setEachRows } from '../../../data-api/eachStudent.ts';
import type { Fields } from '../../../data-api/check.ts';
import type { Move } from '../../../data-api/gradeMoves.ts';
import { movesOf, undoGrading } from '../../../data-api/gradeMoves.ts';
import { saveHandouts } from '../../../data-api/handouts.ts';
import type { AssessmentId, ChangeId, ClassId } from '../../../data-api/ids.ts';
import { moveScoresTo, saveRubric, saveRubricBehind } from '../../../data-api/rubricSave.ts';
import type { WholeRubric } from '../../../data-api/wholeRubric.ts';
import { isSame } from '../../../data-api/same.ts';
import { readWorkAsked, saveWorkAsked } from '../../../data-api/workAsked.ts';
import type { AssessmentDraft, Stop } from './draft.ts';
import { stopOf, workOf } from './draft.ts';
import { eachQuestion, eachSettings, eachTicks, eachWords, hasEach } from './each.ts';
import type { AssessmentForm } from './form.ts';
import { withDraft } from './form.ts';
import { lostWords, withLink } from './handouts.ts';
import { LABELS } from './labels.ts';
import type { SaveQuestion } from './questions.ts';
import { gradeChanged, gradeQuestion, rubricQuestion } from './questions.ts';
import { isBlankSaved, withBlankKept } from './rubricChosen.ts';

/** The buttons at its foot. A Draft is only the teacher's until it is assigned. */
export type SaveAs = 'create' | 'draft' | 'another' | 'save' | 'assign';

const REFUSED = { 'not found': LABELS.notFound, 'not allowed': LABELS.notAllowed } as const;

/** Creates it, or says what stopped it. */
export function draftCreated(classId: ClassId, draft: AssessmentDraft, more: AlsoNew = {}): Stop | null {
  const stop = stopOf(classId, draft);
  if (stop) return stop;
  const answer = createAssessment(classId, workOf(draft), more);
  return answer === 'created' ? null : { at: 'form', words: REFUSED[answer] };
}

const editOf = ({ editing, first, draft }: AssessmentForm, as: SaveAs): Edit | null =>
  editing && { id: editing.id, was: workOf(first), now: workOf(draft), assigns: as === 'assign' };

/** The work as it is stored, and as the save would leave it. Null for a new one. */
function piecesOf(form: AssessmentForm, as: SaveAs) {
  const edit = editOf(form, as);
  const before = edit && storedPiece(form.classId, edit.id);
  const after = edit && editedPiece(form.classId, edit);
  return before && after ? { before, after } : null;
}

function movesIn(form: AssessmentForm, as: SaveAs): readonly Move[] {
  const pieces = piecesOf(form, as);
  return pieces ? movesOf(form.classId, pieces.before, pieces.after) : [];
}

/** The form a save goes by: a rubric being written is its own now. */
export const settled = (form: AssessmentForm): AssessmentForm =>
  isBlankSaved(form.draft) ? withDraft(form, withBlankKept(form.draft)) : form;

/** What to ask before it is saved, one after another. A No to any writes nothing at all. `form` is settled. */
export function questionsBefore(form: AssessmentForm, was: AssessmentForm, as: SaveAs): readonly SaveQuestion[] {
  const pieces = piecesOf(form, as);
  const isNewRubric = form.draft.rubricId !== was.draft.rubricId;
  return [
    isNewRubric && rubricQuestion(form),
    pieces && eachQuestion(form, pieces.after),
    gradeQuestion(form.first.title, movesIn(form, as)),
  ].flatMap(question => question || []);
}

export interface Saved {
  readonly stop: Stop | null;
  readonly id: AssessmentId;
  /** What it did to grades. '' for nothing. */
  readonly words: string;
  /** Takes back what moved grades, and not the rest of the save. */
  readonly undo: ChangeId | null;
  /** The work as it was and as it is now. Null for a new one. */
  readonly pieces: SavedPieces | null;
  /** What to say of handouts that could not be kept, once the last has been tried. '' when all were. */
  readonly lost: Promise<string>;
}

interface SavedPieces {
  readonly before: Fields;
  readonly after: Fields;
}

/** A rubric written here starts pair and group work as this work does. A copy keeps what it was copied with. */
function rubricToSave(form: AssessmentForm): WholeRubric | null {
  const { made, rubricId, scoring } = form.draft;
  if (!made || scoring !== 'rubric' || made.rubric.id !== rubricId) return null;
  if (made.keepsEach || !hasEach(form)) return made.rubric;
  const on = eachTicks(form).filter(({ isOn }) => isOn);
  return {
    ...made.rubric,
    rows: made.rubric.rows.map(row => ({ ...row, isEach: on.some(({ id }) => id === row.id) })),
  };
}

/** Saves the rubric made for it. Scores that follow a copy need the server's ids, so only then is it waited for: any other
    goes behind, and the work takes its lasting id when that comes. */
async function withRubricSaved(form: AssessmentForm): Promise<{ form: AssessmentForm; saved: WholeRubric | null }> {
  const { classId, draft, editing } = form;
  const rubric = rubricToSave(form);
  if (!rubric) return { form, saved: null };
  if (!draft.made?.from || !editing?.scored) {
    saveRubricBehind(classId, rubric);
    return { form, saved: null };
  }
  const saved = await saveRubric(classId, rubric);
  return { form: { ...form, draft: { ...draft, rubricId: saved.id } }, saved };
}

/** Saves it, once every question is answered. `form` is settled. */
export async function formSaved(form: AssessmentForm, as: SaveAs, more: AlsoNew = {}): Promise<Saved> {
  const { classId, draft, first, editing } = form;
  const id = editing?.id ?? draft.id;
  const stopped = (stop: Stop): Saved => ({ stop, id, words: '', undo: null, pieces: null, lost: Promise.resolve('') });
  const stop = stopOf(classId, draft, editing && first);
  if (stop) return stopped(stop);
  const [settings, ticks] = [eachSettings(form), eachTicks(form)];
  const { form: ready, saved } = await withRubricSaved(form);
  const pieces = piecesOf(ready, as);
  const edit = editOf(ready, as);
  if (edit) {
    const answer = saveEdit(classId, edit);
    if (answer !== 'saved') return stopped({ at: 'form', words: REFUSED[answer] });
    if (saved && draft.made?.from)
      moveScoresTo(classId, id, { rubric: draft.made.rubric, from: draft.made.from }, saved);
  } else {
    const refused = draftCreated(classId, ready.draft, { ...more, isDraft: as === 'draft' });
    if (refused) return stopped(refused);
  }
  const rows = setEachRows(classId, id, settings);
  // Untouched, it stays as it is now: it may have come since the form opened.
  const work = editing && isSame(draft.work, first.work) ? readWorkAsked(classId, id) : draft.work;
  saveWorkAsked(classId, id, work, draft.together.way, {
    way: editing && first.together.way,
    due: editing ? first.due : '',
  });
  const moves = pieces ? movesOf(classId, pieces.before, pieces.after) : [];
  const words = [gradeChanged(first.title, moves), eachWords(classId, rows.back, ticks)].filter(Boolean).join(' ');
  const lost = saveHandouts(classId, id, first.handouts.list, withLink(draft.handouts).list).then(lostWords);
  const undo = pieces && words ? undoGrading(classId, pieces.before, pieces.after, rows.takeBack) : null;
  return { stop: null, id, words, undo, pieces, lost };
}
