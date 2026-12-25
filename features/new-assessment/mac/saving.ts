// Saving the form for the Mac: each question in turn, then what follows in the teacher's other classes (web/AfterSave.tsx,
// web/useNewAssessment.tsx).
import type { NewScoring } from '../../../data-api/assessmentFields.ts';
import type { CopyPlan } from '../../../data-api/classCopies.ts';
import type { AssessmentId } from '../../../data-api/ids.ts';
import { toCategoryId } from '../../../data-api/ids.ts';
import type { LinkedChange } from '../../../data-api/linkedCopies.ts';
import { givePlanCheck } from '../../../data-api/planCheck.ts';
import { quizOnForm } from '../../../data-api/quizOnForm.ts';
import { isSame } from '../../../data-api/same.ts';
import { saveWorkAsked } from '../../../data-api/workAsked.ts';
import type { Talk, TalkAsk, TalkPart } from '../../../data-api/talk.ts';
import { startTalk, talkPart, yesOrCancel } from '../../../data-api/talk.ts';
import type { Asks, SavedWork } from '../model/afterSave.ts';
import { afterSave, savedWork } from '../model/afterSave.ts';
import {
  addWords,
  mustPickCategory,
  needsCheck,
  planNotes,
  updateNotes,
  updateQuestion,
  withCategory,
} from '../model/classes.ts';
import type { AssessmentForm } from '../model/form.ts';
import { another, openForm, stopOfForm } from '../model/form.ts';
import { LABELS } from '../model/labels.ts';
import { changeHeld, dropForm, heldForm, holdForm, replaceHeld, stopHeld } from '../model/page.ts';
import type { SaveQuestion } from '../model/questions.ts';
import { scoringQuestion } from '../model/questions.ts';
import type { SaveAs, Saved } from '../model/saving.ts';
import { formSaved, questionsBefore, settled } from '../model/saving.ts';
import { scoringWays } from '../model/scoring.ts';
import { quizHeld } from './quizOn.ts';

export async function isSure(talk: Talk, question: SaveQuestion | null, isDanger = false): Promise<boolean> {
  if (!question) return true;
  const { title, message, yes } = question;
  const { button } = await talk.ask(yesOrCancel(title, message, yes, isDanger));
  return button === 'yes';
}

/** Checks, asks, then saves. Null when it stopped: the form says why, or a question was answered No. */
async function saved(talk: Talk, as: SaveAs): Promise<Saved | null> {
  const form = heldForm()?.form;
  if (!form || !quizOnForm().mayBeSaved()) return null;
  const ready = settled(form);
  const stop = stopOfForm(ready);
  // It stops once for a rubric deleted elsewhere.
  if (stop?.at === 'rubric') replaceHeld({ ...form, isRubricLost: false });
  stopHeld(stop);
  if (stop) return null;
  // One after another: each says what it would do.
  for (const question of questionsBefore(ready, form, as)) if (!(await isSure(talk, question))) return null;
  const done = await formSaved(ready, as);
  stopHeld(done.stop);
  return done.stop ? null : done;
}

/** What students are asked to send isn't saved while the piece is a quiz, so it goes once the quiz is off. */
function saveWork({ classId, draft, first }: AssessmentForm, id: AssessmentId): void {
  if (isSame(draft.work, first.work)) return;
  saveWorkAsked(classId, id, draft.work, draft.together.way, { way: first.together.way, due: first.due });
}

/** What the last save left to do elsewhere. */
let left: SavedWork | null = null;

/** Ends with "saved", "another" for a fresh form, or '' when it stopped. */
export const formSaving = (way: SaveAs): string =>
  startTalk(async talk => {
    const form = heldForm()?.form;
    const quiz = form && quizHeld(form);
    const done = await saved(talk, way);
    if (!form || !quiz || !done) return '';
    quizOnForm().save(done.id); // first, so a copy for another class takes the quiz too
    if (quiz.isTakenOff) saveWork(form, done.id);
    left = savedWork(form.classId, form.draft, done);
    if (way !== 'another') {
      quizOnForm().drop();
      dropForm();
      return `saved ${done.id}`;
    }
    holdForm(another(openForm(form.classId), quiz.own.draft), `Created ${form.draft.title.trim()}.`);
    return 'another';
  });

const updateAsk = (changes: readonly LinkedChange[]): TalkAsk => ({
  title: LABELS.updateOthers,
  message: updateQuestion(changes),
  parts: changes.map(change =>
    talkPart(change.copy.classId, change.copy.className, {
      isOn: true,
      lines: change.says,
      notes: updateNotes(change),
    }),
  ),
  buttons: [
    { id: 'cancel', name: LABELS.onlyThis, look: 'cancel' },
    { id: 'yes', name: LABELS.update, look: 'main' },
  ],
});

const partOf = (plan: CopyPlan, at: number): TalkPart =>
  talkPart(String(at), plan.heading ?? plan.className, {
    notes: planNotes(plan),
    pick: mustPickCategory(plan)
      ? {
          label: plan.categoryWas ? `There’s no “${plan.categoryWas}” category here. Use` : LABELS.category,
          choices: [{ id: '', name: LABELS.chooseCategory }, ...plan.categories.map(({ id, name }) => ({ id, name }))],
          chosen: '',
          needed: plan.needsCategory ? LABELS.needsCategory : '',
        }
      : null,
  });

/** Check Before Adding: a category picked in each class that has none by the name, and what will be left off. */
async function checked(talk: Talk, plans: readonly CopyPlan[], yes: string): Promise<readonly CopyPlan[] | null> {
  if (!plans.some(needsCheck)) return plans;
  const { button, picked } = await talk.ask({
    title: LABELS.checkFirst,
    message: '',
    parts: plans.flatMap((plan, at) => (needsCheck(plan) ? partOf(plan, at) : [])),
    buttons: [
      { id: 'cancel', name: LABELS.dontAdd, look: 'cancel' },
      { id: 'yes', name: yes, look: 'main' },
    ],
  });
  if (button !== 'yes') return null;
  return plans.map((plan, at) => {
    const id = picked[at];
    return id ? withCategory(plan, toCategoryId(id)) : plan;
  });
}

const asksOf = (talk: Talk): Asks => ({
  say: ({ words, undo }) => talk.tell(words, undo),
  fail: reportError,
  update: async changes => {
    const { button, on } = await talk.ask(updateAsk(changes));
    return button === 'yes' ? changes.filter(({ copy }) => on.includes(copy.classId)) : [];
  },
  check: plans => checked(talk, plans, addWords(plans)),
});

/** What follows the save, over whichever page is open by then. */
export const formFollowed = (): string =>
  startTalk(async talk => {
    const work = left;
    left = null;
    if (work) await afterSave(work, asksOf(talk));
    return '';
  });

/** Another way to score it, which asks first on scored work. */
export const formScoring = (way: string): string =>
  startTalk(async talk => {
    const form = heldForm()?.form;
    const scoring: NewScoring | undefined =
      form && scoringWays(form.classId, form.draft.scoring).find(({ id }) => id === way)?.id;
    if (form && scoring && (await isSure(talk, scoringQuestion(form, scoring), true)))
      changeHeld(() => ({ scoring, isAsLast: false }));
    return '';
  });

// Add From Another Class asks the same of the copies it adds (data-api/planCheck.ts).
givePlanCheck((talk, plans) => checked(talk, plans, LABELS.add));
