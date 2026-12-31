// How a class of each grade shows its grades before the teacher chooses.
import type { GradingStyle } from './classes.ts';

/** What a class with no style saved shows: letters from grade 10. */
export function styleFor(grade: string): GradingStyle {
  const level = Number.parseInt(grade, 10);
  return level >= 10 && level <= 12 ? 'letter' : 'proficiency';
}

/** Letters from grade 10, and proficiency before it. */
export const styleOfGrade = (grade: string): GradingStyle => styleFor(grade);

/** A class that shows letters starts on the BC letter bands. */
export const startsOnBands = (grade: string): boolean => styleFor(grade) === 'letter';
