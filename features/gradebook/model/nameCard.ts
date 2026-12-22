// What the card on a student's name says of their grade, and the line it draws of it over the year.
import type { CategoryGrade, LinePoint, StudentCard } from '../../../data-api/card.ts';

/** "Proficient (3.1)", "B 78%", or "No Evidence" before they have a grade. */
export function gradeWords({ grade, word }: Pick<StudentCard, 'grade' | 'word'>): string {
  if (!grade.text) return 'No Evidence';
  return word ? `${word} (${grade.text})` : grade.text;
}

/** The bars in words, for a screen reader. */
export function categoryWords(categories: readonly CategoryGrade[]): string {
  return categories
    .map(({ name, grade, share }) => `${name} ${grade.text || 'not yet graded'}, ${share}% of the grade`)
    .join('; ');
}

/** The line's size, with room inside it for the dot at its end. */
export const LINE = { width: 104, height: 34, pad: 4 };

/** Where each point of the line is drawn, to a tenth of a pixel. */
export function linePlaces(line: readonly LinePoint[]): readonly { readonly x: number; readonly y: number }[] {
  const { width, height, pad } = LINE;
  const tenth = (px: number) => Math.round(px * 10) / 10;
  return line.map(({ across, up }) => ({
    x: tenth(pad + across * (width - 2 * pad)),
    y: tenth(height - pad - up * (height - 2 * pad)),
  }));
}
