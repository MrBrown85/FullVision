// The levels to press, and a points box, as the Mac draws them wherever a quiz has one.
import type { LevelNumber } from '../../../data-api/marks.ts';
import { LEVELS } from '../model/answers.ts';

export interface QuizLevelButton {
  readonly level: LevelNumber;
  readonly name: string;
  /** suggested: a dashed edge, never taken for a grade. */
  readonly state: 'off' | 'saved' | 'suggested';
}

/** `words`: "Proficient +", where the one it is on says more than its name. */
export const levelButtons = (on: number, isSaved: boolean, words = ''): readonly QuizLevelButton[] =>
  LEVELS.map(({ level, name }) => {
    const isOn = level === on;
    return { level, name: (isOn && words) || name, state: isOn ? (isSaved ? 'saved' : 'suggested') : 'off' };
  });

export interface QuizPointsBox {
  /** "Points for Question 3, Ava Lee". */
  readonly label: string;
  /** '' while it waits for some: the box is dashed. */
  readonly text: string;
  readonly worth: number;
  readonly canLess: boolean;
  readonly canMore: boolean;
}

export const pointsBox = (label: string, points: number | null, worth: number): QuizPointsBox => ({
  label,
  text: points === null ? '' : String(points),
  worth,
  canLess: points === null || points > 0,
  canMore: points === null || points < worth,
});
