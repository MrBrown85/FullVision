// How a class of each grade shows its grades before the teacher chooses.
import type { GradingStyle } from './classes.ts';

/** What a class with no style saved shows: letters from grade 10. */
export function styleOfGrade(grade: string): GradingStyle {
  const level = Number.parseInt(grade, 10);
  return level >= 10 && level <= 12 ? 'letter' : 'proficiency';
}

/** A class that shows letters starts on the BC letter bands. */
export const startsOnBands = (grade: string): boolean => styleOfGrade(grade) === 'letter';
