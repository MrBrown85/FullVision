// The quiz on the Mac's assessment form. It stays in the app's engine: the Mac says what was typed or pressed, and is given
// all it shows. The form's own rules ask after it through data-api/quizOnForm.ts.
import { noteChoice } from '../../../data-api/changes.ts';
import type { AssessmentId } from '../../../data-api/ids.ts';
import type { MadeQuestion, MadeQuiz } from '../../../data-api/quizMade.ts';
import { lookForMaking, mayMakeQuiz, quizSetsPoints } from '../../../data-api/quizMaking.ts';
import type { QuizFormSays } from '../../../data-api/quizOnForm.ts';
import { giveQuizOnForm } from '../../../data-api/quizOnForm.ts';
import type { HeldQuiz } from '../model/held.ts';
import {
  answeredOf,
  isHeldChanged,
  NO_QUIZ,
  READING,
  readHeld,
  savedHeld,
  settledHeld,
  startedQuiz,
  triedHeld,
} from '../model/held.ts';
import type { Making } from '../model/making.ts';
import { changeQuestion } from '../model/making.ts';
import type { MadeOn } from '../model/problems.ts';
import { totalPoints } from '../model/problems.ts';

export interface OnForm {
  readonly held: HeldQuiz;
  readonly says: QuizFormSays;
  readonly assessmentId: AssessmentId | null;
  /** A new quiz as it opened, which is nothing to lose. */
  readonly started: MadeQuiz | null;
  /** New Quiz was asked for, and waits to hear that the class takes one. */
  readonly isWanted: boolean;
  readonly note: string;
  readonly isPreview: boolean;
}

let now: OnForm | null = null;
export const onForm = (): OnForm | null => now;

export const madeOn = ({ says, held }: OnForm): MadeOn => ({ ...says, answered: answeredOf(held) });

export function changeOnForm(change: (now: OnForm) => Partial<OnForm>): void {
  if (now) now = { ...now, ...change(now) };
}

export const changeMaking = (change: (making: Making, on: MadeOn, id: AssessmentId | null) => Making): void =>
  changeOnForm(form => {
    const { held, assessmentId } = form;
    return held.making ? { held: { ...held, making: change(held.making, madeOn(form), assessmentId) } } : {};
  });

/** The open question. */
export function openQuestion(): MadeQuestion | null {
  const making = now?.held.making;
  return making?.quiz.questions.find(({ key }) => key === making.open) ?? null;
}

export function changeOpen(change: (question: MadeQuestion) => MadeQuestion): void {
  const question = openQuestion();
  if (question) changeMaking(making => changeQuestion(making, change(question)));
}

export const settleOnForm = (isMine: boolean): void =>
  changeOnForm(({ held, says, assessmentId }) =>
    assessmentId ? { held: settledHeld(says.classId, assessmentId, held, isMine) } : {},
  );

function start(): void {
  changeOnForm(({ held, says, isWanted }) => {
    if (!isWanted || !mayMakeQuiz(says.classId)) return {};
    const making = startedQuiz(says);
    return { held: { ...held, making }, started: making.quiz, isWanted: false };
  });
}

function open(says: QuizFormSays, assessmentId: AssessmentId | null, isNew: boolean): void {
  clearTimeout(waiting);
  waiting = undefined;
  const held = assessmentId ? READING : NO_QUIZ;
  const own: OnForm = { held, says, assessmentId, started: null, isWanted: isNew, note: '', isPreview: false };
  now = own;
  start();
  const read = async () => {
    await lookForMaking(says.classId);
    const found = assessmentId ? await readHeld(says.classId, assessmentId) : null;
    // Another form may be open by now.
    if (now?.says.classId !== says.classId || now.assessmentId !== assessmentId) return;
    if (found && !now.held.opened) now = { ...now, held: found };
    start();
    noteChoice();
  };
  read().catch(reportError);
}

/** How long New Quiz waits for the class's scores. Past it the teacher may be well into an assessment with none. */
const LONGEST_WAIT = 5000;
let waiting: ReturnType<typeof setTimeout> | undefined;

function stopWaiting(): void {
  waiting ??= setTimeout(() => changeOnForm(() => ({ isWanted: false })), LONGEST_WAIT);
}

const isTypedOn = ({ held, started }: OnForm): boolean =>
  isHeldChanged(held) && JSON.stringify(held.making?.quiz) !== JSON.stringify(started);

giveQuizOnForm({
  open,
  hear: (says, isReady) => {
    changeOnForm(() => ({ says }));
    if (!now) return { hasCard: false, isTyped: false, total: null, isTakenOff: false };
    if (isReady && now.isWanted) stopWaiting();
    const { opened, making } = now.held;
    const setsPoints = says.scoring === 'points' && quizSetsPoints(says.classId, now.assessmentId);
    return {
      hasCard: making !== null || !opened,
      isTyped: isTypedOn(now),
      total: making && setsPoints ? String(totalPoints(making.quiz)) : null,
      isTakenOff: Boolean(opened?.isSaved) && !making,
    };
  },
  mayBeSaved: () => {
    if (!now) return true;
    const { mayBeSaved, held, note } = triedHeld(now.held, madeOn(now), now.assessmentId);
    now = { ...now, held, note, isPreview: now.isPreview && mayBeSaved };
    return mayBeSaved;
  },
  save: id =>
    changeOnForm(form => {
      const held = savedHeld(form.says.classId, id, form.held);
      // A new assessment's form goes on to the next, with no quiz yet.
      return { held: form.assessmentId ? held : NO_QUIZ, started: null, note: '' };
    }),
  drop: () => {
    now = null;
  },
});
