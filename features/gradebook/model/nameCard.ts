// What the card on a student's name says of their grade, and the line it draws of it over the year.
import type { CategoryGrade, LinePoint, StudentCard } from '../../../data-api/card.ts';
import { readStudentCard } from '../../../data-api/card.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';

const DOOR = { readStudentCard };

/** The card's own words. */
export const CARD_WORDS = {
  missing: 'Missing Work',
  gains: 'If Handed In',
  line: 'The grade over the year',
} as const;

/** "3 More", under the missing work listed. '' when it is all listed. */
export const moreWords = (more: number): string => (more > 0 ? `${more} More` : '');

/** "+4%": what handing a piece in adds. '' where that can't be told. */
export const gainWords = (gain: number | null): string => (gain ? `+${gain}%` : '');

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

/** Where a point of the line is drawn: across from the left, and down from the top. */
interface LinePlace {
  readonly x: number;
  readonly y: number;
}

/** Where each point of the line is drawn, to a tenth of a pixel. */
export function linePlaces(line: readonly LinePoint[]): readonly LinePlace[] {
  const { width, height, pad } = LINE;
  const tenth = (px: number) => Math.round(px * 10) / 10;
  return line.map(({ across, up }) => ({
    x: tenth(pad + across * (width - 2 * pad)),
    y: tenth(height - pad - up * (height - 2 * pad)),
  }));
}

/** The line's box. */
interface LineSize {
  readonly width: number;
  readonly height: number;
}

/** The card whole, for a screen in another engine (the Mac's): what the web's card says, in its words and places. */
export interface NameCardShown {
  readonly said: StudentCard;
  /** "Proficient (3.1)". */
  readonly grade: string;
  /** The bars in words, for a screen reader. */
  readonly bars: string;
  /** "60%" for each category, in their order. */
  readonly shares: readonly string[];
  readonly places: readonly LinePlace[];
  readonly lineSize: LineSize;
  readonly lineWords: string;
  readonly missingHead: string;
  /** Over what each piece would add. '' when that can't be told for any. */
  readonly gainsHead: string;
  /** "+4%" for each missing piece, in their order. */
  readonly gains: readonly string[];
  readonly more: string;
}

export function nameCardAt(classId: ClassId, studentId: StudentId, door: typeof DOOR = DOOR): NameCardShown {
  const said = door.readStudentCard(classId, studentId);
  return {
    said,
    grade: gradeWords(said),
    bars: categoryWords(said.categories),
    shares: said.categories.map(({ share }) => `${share}%`),
    places: linePlaces(said.line),
    lineSize: { width: LINE.width, height: LINE.height },
    lineWords: CARD_WORDS.line,
    missingHead: CARD_WORDS.missing,
    gainsHead: said.missing.some(({ gain }) => gain !== null) ? CARD_WORDS.gains : '',
    gains: said.missing.map(({ gain }) => gainWords(gain)),
    more: moreWords(said.more),
  };
}
