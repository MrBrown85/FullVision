// The quiz on an assessment's form while the form is open: as it was read, as it is being made, and what a save does. The
// web keeps it in the page (web/making/useMaking.ts), and the Mac in the app's engine (mac/maker.ts).
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import type { MadeQuestion, MadeQuiz } from '../../../data-api/quizMade.ts';
import { newQuestion, newQuiz } from '../../../data-api/quizMade.ts';
import type { OpenedQuiz } from '../../../data-api/quizMaking.ts';
import { forgetUnsentQuiz, newerQuiz, openQuiz, quizBar, saveMadeQuiz } from '../../../data-api/quizMaking.ts';
import { describePicture, loadDescriptions, pictureDescription } from '../../../data-api/quizPictures.ts';
import { thinnest } from './kinds.ts';
import type { Making } from './making.ts';
import { isFinished, makingOf, placed, tried } from './making.ts';
import type { MadeOn } from './problems.ts';

export interface HeldQuiz {
  /** Null while it is on its way. */
  readonly opened: OpenedQuiz | null;
  /** Null while the assessment has no quiz. */
  readonly making: Making | null;
  /** As it was read or last saved. */
  readonly base: MadeQuiz | null;
}

const NOTHING_SAVED: OpenedQuiz = {
  quiz: null,
  isSaved: false,
  savedAt: null,
  answered: [],
  sent: 0,
  shownOn: '',
  said: '',
  isStale: false,
  theirs: null,
  theirsAt: null,
};
/** On a new assessment, or one whose quiz can't be read: that isn't shown, and is left alone. */
export const NO_QUIZ: HeldQuiz = { opened: NOTHING_SAVED, making: null, base: null };
export const READING: HeldQuiz = { opened: null, making: null, base: null };

const BARS = {
  none: '',
  scores: 'This assessment already has scores, so a quiz cannot be added to it. Make a new assessment for the quiz.',
  work: 'This assessment already has students’ work, so a quiz cannot be added to it. Make a new assessment for the quiz.',
  unknown: 'This class’s scores are still loading. Save again in a moment.',
} as const;

const describe = (classId: ClassId, question: MadeQuestion): MadeQuestion => {
  const { picture } = question;
  if (!picture || picture.description !== null) return question;
  return { ...question, picture: { ...picture, description: pictureDescription(classId, picture.id) } };
};
const described = (classId: ClassId, quiz: MadeQuiz): MadeQuiz => ({
  ...quiz,
  questions: quiz.questions.map(question => describe(classId, question)),
});

function heldFrom(classId: ClassId, found: OpenedQuiz | null): HeldQuiz {
  if (!found) return NO_QUIZ;
  const base = found.theirs && described(classId, found.theirs);
  if (!found.quiz) return { opened: found, making: null, base };
  const quiz = found.quiz === found.theirs && base ? base : described(classId, found.quiz);
  return { opened: found, making: makingOf(quiz), base };
}

/** Reads the saved quiz. */
export async function readHeld(classId: ClassId, assessmentId: AssessmentId): Promise<HeldQuiz> {
  const found = await openQuiz(classId, assessmentId);
  if (found?.quiz?.questions.some(({ picture }) => picture)) await loadDescriptions(classId, assessmentId);
  return heldFrom(classId, found);
}

/** New Quiz: one question, open for typing. */
export function startedQuiz(on: Pick<MadeOn, 'competencyIds'>): Making {
  const question = newQuestion('choice', thinnest([], on.competencyIds));
  const unplaced = on.competencyIds.length ? [] : [question.key];
  return { ...makingOf(newQuiz(question), question.key), unplaced };
}

export const isHeldChanged = ({ opened, making, base }: HeldQuiz): boolean =>
  opened !== null && JSON.stringify(making?.quiz ?? null) !== JSON.stringify(base);

/** A quiz on a form, and as it opened there if it is new. */
export interface KeptQuiz {
  readonly held: HeldQuiz;
  readonly started: MadeQuiz | null;
}
/** A new quiz as it opened is nothing to lose. */
export const isTypedOn = ({ held, started }: KeptQuiz): boolean =>
  isHeldChanged(held) && JSON.stringify(held.making?.quiz) !== JSON.stringify(started);

/** Goes on with the competencies the form has now. Itself when that changes nothing. */
export function placedOn(kept: KeptQuiz, on: Pick<MadeOn, 'competencyIds'>): KeptQuiz {
  const { held, started } = kept;
  const making = held.making && placed(held.making, on);
  if (!making || making === held.making) return kept;
  return { held: { ...held, making }, started: isTypedOn(kept) ? started : making.quiz };
}

/** The saved questions that a student has answered. */
export const answeredOf = ({ opened }: HeldQuiz): readonly MadeQuestion[] =>
  opened?.theirs?.questions.filter(({ id }) => id && opened.answered.includes(id)) ?? [];

/** Saves the quiz after its assessment, which may have just been made. */
export function savedHeld(classId: ClassId, id: AssessmentId, held: HeldQuiz): HeldQuiz {
  const { opened, making } = held;
  if (!opened || !isHeldChanged(held)) return held;
  if (!making) {
    if (opened.isSaved) saveMadeQuiz(classId, id, null, opened.savedAt);
    return held;
  }
  for (const { picture } of making.quiz.questions) {
    if (picture && picture.description !== null) describePicture(classId, picture.id, picture.description);
  }
  const savedAt = saveMadeQuiz(classId, id, making.quiz, opened.savedAt);
  // Made now, so a competency chosen later moves none of its questions.
  const saved = { ...making, unplaced: [] };
  return { opened: { ...opened, isSaved: true, savedAt, said: '' }, making: saved, base: making.quiz };
}

/** Changed on another computer: the teacher's questions go over the others at the next save, or theirs take their
    place. */
export function settledHeld(classId: ClassId, id: AssessmentId, held: HeldQuiz, isMine: boolean): HeldQuiz {
  if (!held.opened?.isStale) return held;
  forgetUnsentQuiz(classId, id);
  const { theirs, theirsAt } = held.opened;
  const opened = { ...held.opened, isStale: false, said: '', savedAt: theirsAt, isSaved: theirs !== null };
  if (isMine) return { ...held, opened };
  const base = theirs && described(classId, theirs);
  return { opened, base, making: base && makingOf(base) };
}

/** Whether the assessment may be saved with the quiz as it stands. If not, `held` shows what is wrong, and `note` says
    what no question can. */
export function triedHeld(
  held: HeldQuiz,
  on: MadeOn,
  assessmentId: AssessmentId | null,
): { readonly mayBeSaved: boolean; readonly held: HeldQuiz; readonly note: string } {
  const { opened, making } = held;
  const { classId } = on;
  const stop = (now: HeldQuiz, note = '') => ({ mayBeSaved: false, held: now, note });
  if (!opened) return stop(held); // its questions are still being read
  const newer = assessmentId && !opened.isStale ? newerQuiz(classId, assessmentId, opened) : null;
  if (newer) return stop({ ...held, opened: newer });
  if (opened.isStale) return stop(held);
  if (!making) return { mayBeSaved: true, held, note: '' };
  const bar = opened.isSaved ? 'none' : quizBar(classId, assessmentId);
  if (bar === 'none' && isFinished(making, on)) return { mayBeSaved: true, held, note: '' };
  return stop({ ...held, making: tried(making, on, assessmentId) }, BARS[bar]);
}
