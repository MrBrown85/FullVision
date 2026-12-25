// What a press on a level, a mark or a status saves. The one that is on comes off, so the second press of a double click has
// to count for nothing (docs/decisions/2026-12-24-a-double-click-counts-once.md): on levels and marks ui/isRepeatPress.ts
// tells it, and a status has its own guard here, as in the Grader.
import type { Cell, LevelNumber, Status } from '../../../data-api/marks.ts';
import type { QuizLevel } from '../../../data-api/quizTries.ts';
import { LEVELS } from './answers.ts';

/** A competency's level. On one with + or − a press gives the plain level. */
export function levelAfter(saved: QuizLevel['saved'], to: LevelNumber) {
  const clears = saved?.level === to && saved.words === LEVELS.find(({ level }) => level === to)?.name;
  return clears ? null : { level: to, plusMinus: 0 as const };
}

/** An answer's own level. */
export const answerLevelAfter = (saved: number, to: LevelNumber): LevelNumber | null => (saved === to ? null : to);

/** Complete or Incomplete. */
export const markAfter = (saved: boolean | null, isComplete: boolean): boolean | null =>
  saved === isComplete ? null : isComplete;

const DOUBLE_PRESS = 300;
let pressed = { on: '', at: 0 };

/** The second press of a double on Missing, Excused or Late. Asked once for each press. */
export function isDoublePress(cell: Cell, status: Status): boolean {
  const on = [cell.studentId, cell.assessmentId, status].join('|');
  const at = Date.now();
  if (pressed.on === on && at - pressed.at < DOUBLE_PRESS) return true;
  pressed = { on, at };
  return false;
}
