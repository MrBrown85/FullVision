// The rubric editor's window for the Mac, and the rubric written on the form itself.
import type { ClassId, RowId, RubricId } from '../../../data-api/ids.ts';
import { holdRubric, heldRubric } from '../../../data-api/heldRubric.ts';
import { sixPointRubric } from '../../../data-api/rubricStarts.ts';
import { isSame } from '../../../data-api/same.ts';
import type { RubricStyle } from '../../../data-api/wholeRubric.ts';
import { readRowsScored, readWholeRubric } from '../../../data-api/wholeRubric.ts';
import { LABELS } from '../model/labels.ts';
import { changeHeld, heldForm } from '../model/page.ts';
import { discardRubric, newRubric, pointsNote, removeQuestion, tidied, withStyle } from '../model/rubricEdit.ts';
import type { EditorShown } from './editor.ts';
import { editorOf } from './editor.ts';
import type { FormShown } from './form.ts';
import { readFormShown } from './form.ts';
import type { RubricAct, RubricTagGroup } from './rubricActs.ts';
import { rubricAfter, tagGroups } from './rubricActs.ts';

interface RubricAsks {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
}

export interface RubricWindow {
  /** New Rubric, or Edit Rubric. */
  readonly title: string;
  readonly editor: EditorShown;
  /** Said while a change to points moves past grades. '' for none. */
  readonly note: string;
  /** Before it is closed, when something would be lost. */
  readonly discard: RubricAsks | null;
}

/** Null while no window is open. */
export function readRubricWindow(): RubricWindow | null {
  const held = heldRubric();
  if (!held) return null;
  const { classId, was, now, isNew } = held;
  const isChanged = isNew || !isSame(was, now);
  const { title, message, yes } = discardRubric(now);
  return {
    title: isNew ? LABELS.newRubric : LABELS.editRubric,
    editor: editorOf(classId, now, row => row.isEach),
    note: pointsNote(was, now, readRowsScored(classId, was.id)),
    discard: isChanged ? { title, message, yes } : null,
  };
}

/** One of the class's own. */
export function rubricWindowOpened(classId: ClassId, id: RubricId): RubricWindow | null {
  const was = readWholeRubric(classId, id);
  holdRubric(was && { classId, was, now: was, isNew: false, from: null });
  return readRubricWindow();
}

/** `guide`: a six-point guide's key, or '' for the six levels with no words. Null for a blank one of the style. */
export function newRubricOpened(classId: ClassId, style: RubricStyle, guide: string | null): RubricWindow | null {
  const was = guide === null ? withStyle(newRubric(), style) : sixPointRubric(guide);
  holdRubric({ classId, was, now: was, isNew: true, from: null });
  return readRubricWindow();
}

export const rubricWindowClosed = (): void => holdRubric(null);

export function rubricWindowDid(act: RubricAct): RubricWindow | null {
  const held = heldRubric();
  if (held) holdRubric({ ...held, now: rubricAfter(held.classId, held.now, act) });
  return readRubricWindow();
}

/** Before a row students are scored on is taken off. Null when nothing is lost. */
export function rubricRowAsk(rowId: RowId): RubricAsks | null {
  const held = heldRubric();
  const row = held?.now.rows.find(({ id }) => id === rowId);
  const scored = held ? (readRowsScored(held.classId, held.was.id)[rowId] ?? 0) : 0;
  return row && scored ? removeQuestion(row, scored) : null;
}

/** Ready to save: false when it has no name. */
export function rubricWindowReady(): boolean {
  const held = heldRubric();
  if (!held?.now.name.trim()) return false;
  holdRubric({ ...held, now: tidied(held.now, held.now.name) });
  return true;
}

/** What a row, the whole rubric ('') or a new row ('new') may be linked to, in the window, or on the form. */
export function rubricTagGroups(isWindow: boolean, row: string, search: string): readonly RubricTagGroup[] {
  const held = heldRubric();
  const form = heldForm()?.form;
  if (isWindow) return held ? tagGroups(held.classId, held.now, row, search) : [];
  return form?.draft.blank ? tagGroups(form.classId, form.draft.blank.now, row, search) : [];
}

/** What is typed in the rubric being written on the form. Grade Individually there is the work's own. */
export function formBlankDid(act: RubricAct): FormShown | null {
  const classId = heldForm()?.form.classId;
  if (classId)
    changeHeld(({ blank }) => (blank ? { blank: { ...blank, now: rubricAfter(classId, blank.now, act) } } : {}));
  return readFormShown();
}
