// Beside the questions: how much evidence each competency has, and Quiz Settings, for the Mac.
import type { QuizCompetency } from '../../../data-api/quizMaking.ts';
import { madeDayWords } from '../../../data-api/quizMaking.ts';
import { plural } from '../model/card.ts';
import type { Making } from '../model/making.ts';
import type { MadeOn } from '../model/problems.ts';
import { needsLastDay, totalPoints } from '../model/problems.ts';
import {
  afterDueChoices,
  afterDueText,
  correctionsText,
  evidenceRows,
  orderText,
  showsText,
  triesText,
} from '../model/settings.ts';
import type { MakerChoice } from './makerShown.ts';

interface MakerEvidence {
  readonly id: string;
  readonly name: string;
  readonly questions: number;
  readonly points: number;
  /** "Needs 2 More". '' for enough. */
  readonly needs: string;
  readonly spoken: string;
  /** The list shows only its questions. */
  readonly isOn: boolean;
}

interface MakerSettings {
  readonly triesWords: string;
  /** 1, 2, or 0 for as many as they like. */
  readonly tries: string;
  readonly counts: string;
  readonly orderWords: string;
  readonly shufflesQuestions: boolean;
  readonly shufflesChoices: boolean;
  readonly showsWords: string;
  readonly showsTotal: boolean;
  readonly rightAndWrong: boolean;
  readonly rightAnswers: boolean;
  readonly correctionsWords: string;
  readonly allowsCorrections: boolean;
  readonly pointsBack: string;
  /** The day Show Answers to Everyone was pressed, in words. '' if it wasn't. */
  readonly answersShown: string;
  readonly afterWords: string;
  /** With no due date there is nothing to choose. */
  readonly hasDue: boolean;
  readonly afterDue: string;
  readonly afterChoices: readonly MakerChoice[];
  readonly openUntil: string;
  readonly isDayUnset: boolean;
}

export interface MakerSide {
  readonly evidence: readonly MakerEvidence[];
  readonly questions: number;
  readonly points: number;
  readonly settings: MakerSettings;
}

function settingsOf({ quiz, isTried }: Making, on: MadeOn, shownOn: string): MakerSettings {
  const { settings } = quiz;
  const day = settings.openUntil && madeDayWords(settings.openUntil);
  return {
    triesWords: triesText(settings),
    tries: String(settings.tries),
    counts: settings.counts,
    orderWords: orderText(settings),
    shufflesQuestions: settings.shufflesQuestions,
    shufflesChoices: settings.shufflesChoices,
    showsWords: showsText(settings),
    showsTotal: settings.showsTotal,
    rightAndWrong: settings.shows !== 'grade',
    rightAnswers: settings.shows === 'answers',
    correctionsWords: correctionsText(settings, shownOn),
    allowsCorrections: settings.corrections !== null,
    pointsBack: settings.corrections ?? '',
    answersShown: shownOn && madeDayWords(shownOn),
    afterWords: afterDueText(settings, on.due, day),
    hasDue: on.due !== '',
    afterDue: settings.afterDue,
    afterChoices: afterDueChoices(settings, day).map(({ id, name }) => ({ id, name })),
    openUntil: settings.openUntil,
    isDayUnset: isTried && needsLastDay(quiz, on),
  };
}

export const sideOf = (
  making: Making,
  on: MadeOn,
  competencies: readonly QuizCompetency[],
  shownOn: string,
): MakerSide => ({
  evidence: evidenceRows(making.quiz, on, competencies).map(({ id, name, questions, points, needs }) => ({
    id,
    name,
    questions,
    points,
    needs: needs > 0 ? `Needs ${needs} More` : '',
    spoken: `${name}: ${plural(questions, 'question')}, ${plural(points, 'point')}. Show only these`,
    isOn: making.only === id,
  })),
  questions: making.quiz.questions.length,
  points: totalPoints(making.quiz),
  settings: settingsOf(making, on, shownOn),
});
