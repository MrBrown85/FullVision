// Putting a rubric on the form for the Mac: one of the class's, a copy, the one written here, or the ticked competencies'.
// On scored work each asks first: another rubric starts unscored (web/rubric/RubricPart.tsx, web/rubric/Chosen.tsx).
import { heldRubric, holdRubric } from '../../../data-api/heldRubric.ts';
import type { ClassId, RubricId } from '../../../data-api/ids.ts';
import { broughtTo } from '../../../data-api/rubricElsewhere.ts';
import { copyRubric, saveRubricBehind, undoRubric } from '../../../data-api/rubricSave.ts';
import type { Talk } from '../../../data-api/talk.ts';
import { startTalk } from '../../../data-api/talk.ts';
import { readRowsScored, readStudentsScored, readWholeRubric } from '../../../data-api/wholeRubric.ts';
import { LABELS } from '../model/labels.ts';
import { changeHeld, heldForm } from '../model/page.ts';
import { rubricQuestion, toRubricQuestion } from '../model/questions.ts';
import type { MadeRubric } from '../model/rubricChosen.ts';
import { chosenRubric, copyName, editQuestion, isWritten, madeOf, rubricNamed } from '../model/rubricChosen.ts';
import { canTakeBack, discardRubric, movesPast, rubricChanged, rubricMoves, tidied } from '../model/rubricEdit.ts';
import { isSure } from './saving.ts';
import { competencyWords, otherUses } from './scoring.ts';

async function put(talk: Talk, made: MadeRubric | null, id: RubricId | null): Promise<void> {
  const form = heldForm()?.form;
  if (!form) return;
  const question = id === form.draft.rubricId ? null : rubricQuestion(form);
  if (await isSure(talk, question, true)) changeHeld(() => ({ made, rubricId: id, blank: null }));
}

/** One of the class's rubrics, or none. */
export const formRubricUsed = (id: RubricId | null): string =>
  startTalk(async talk => {
    const made = heldForm()?.form.draft.made ?? null;
    await put(talk, made?.rubric.id === id ? made : null, id);
    return '';
  });

/** A copy of another class's, saved with the assessment and not linked to the first. */
export const formRubricCopied = (from: ClassId, id: RubricId): string =>
  startTalk(async talk => {
    const form = heldForm()?.form;
    const whole = readWholeRubric(from, id);
    if (!form || !whole) return '';
    const rubric = broughtTo(form.classId, from, whole);
    await put(talk, { rubric, from: null, keepsEach: true }, rubric.id);
    return '';
  });

/** Save Rubric on the form. It has a name by now. */
export const formBlankSaved = (): string =>
  startTalk(async talk => {
    const { blank, made } = heldForm()?.form.draft ?? {};
    if (!blank) return '';
    const rubric = tidied(blank.now, blank.now.name);
    await put(talk, madeOf(rubric, made ?? null), rubric.id);
    return '';
  });

export const formBlankCancelled = (): string =>
  startTalk(async talk => {
    const { blank } = heldForm()?.form.draft ?? {};
    if (blank && isWritten(blank) && !(await isSure(talk, discardRubric(blank.now), true))) return '';
    changeHeld(() => ({ blank: null }));
    return 'closed';
  });

/** The ticked competencies' words made a rubric of this work's own. */
export const formWordsUsed = (): string =>
  startTalk(async talk => {
    const form = heldForm()?.form;
    const rubric = form && competencyWords(form, rubricNamed(form.draft.title, LABELS.competencyRubric), false);
    if (!form || !rubric) return '';
    const question = form.draft.scoring === 'competencies' ? toRubricQuestion(form) : null;
    if (await isSure(talk, question, true))
      changeHeld(() => ({
        made: { rubric, from: null, keepsEach: false },
        rubricId: rubric.id,
        scoring: 'rubric',
        isAsLast: false,
      }));
    return '';
  });

/** Edit Rubric, on one of the class's. When other work is on it, it asks which: all of it, or a copy for this one. Ends
    with "open" once the window has it. */
export const formRubricEdited = (): string =>
  startTalk(async talk => {
    const form = heldForm()?.form;
    const rubric = form && chosenRubric(form.classId, form.draft);
    if (!form || !rubric) return '';
    const { classId, draft, editing } = form;
    const others = otherUses(classId, rubric, editing?.id).length;
    let button = 'all';
    if (others) {
      const { title, message, all, copy } = editQuestion(rubric, others, editing?.scored ?? 0, draft.title);
      const buttons = [
        { id: 'cancel', name: 'Cancel', look: 'cancel' as const },
        { id: 'all', name: all, look: 'plain' as const },
        { id: 'copy', name: copy, look: 'main' as const },
      ];
      ({ button } = await talk.ask({ title, message, parts: [], buttons }));
    }
    if (button === 'cancel') return '';
    if (button === 'all') holdRubric({ classId, was: rubric, now: rubric, isNew: false, from: null });
    else {
      const copy = copyRubric(rubric, copyName(rubric, draft.title));
      holdRubric({ classId, was: copy.rubric, now: copy.rubric, isNew: true, from: copy.from });
    }
    return 'open';
  });

/** Save Rubric in the window the form opened. Ends with "saved", or '' when it was stopped. */
export const formWindowSaved = (): string =>
  startTalk(async talk => {
    const held = heldRubric();
    if (!held) return '';
    const { classId, was, now, from } = held;
    const students = readStudentsScored(classId, was.id);
    const isMoved = movesPast(was, now, students);
    const canUndo = canTakeBack(was, now, readRowsScored(classId, was.id));
    if (isMoved && !(await isSure(talk, rubricMoves(was, students, canUndo)))) return '';
    if (from) await put(talk, { rubric: now, from, keepsEach: true }, now.id);
    else {
      saveRubricBehind(classId, now);
      if (isMoved) talk.tell(rubricChanged(now), canUndo ? undoRubric(classId, was) : null);
    }
    holdRubric(null);
    return 'saved';
  });
