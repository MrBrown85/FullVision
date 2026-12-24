// What the card on a student's name says: their grade and how it has moved, their categories, and their missing work.
import { kept } from './changes.ts';
import { numberOf, textOf } from './check.ts';
import type { Shown } from './grades.ts';
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { studentCard } from '../shared/student-card.ts';

/** How the grade has moved in a month. */
interface GradeMove {
  readonly isUp: boolean;
  /** "5% Since Oct 26", or "From Developing Since Oct 26". */
  readonly words: string;
}

/** A point on the line of the grade over the year: how far across, and how far up, from 0 to 1. */
export interface LinePoint {
  readonly across: number;
  readonly up: number;
}

export interface CategoryGrade {
  readonly name: string;
  /** Its share of the grade, in percent. */
  readonly share: number;
  /** '' when nothing in it is graded. */
  readonly grade: Shown;
  /** How full its bar is, in percent. */
  readonly fill: number;
}

interface MissingPiece {
  readonly title: string;
  /** "Oct 10", as its column shows it. */
  readonly day: string;
  /** The percent handing it in adds. Null when that can't be told: a Proficiency class, or too little work graded. */
  readonly gain: number | null;
}

/** The grade with all the missing work in. */
interface HandedIn {
  /** "With All 3 Handed In". */
  readonly words: string;
  readonly grade: Shown;
}

export interface StudentCard {
  /** '' when they have no grade yet. */
  readonly grade: Shown;
  /** "Proficient". '' in a class that doesn't use the words. */
  readonly word: string;
  readonly move: GradeMove | null;
  /** None with fewer than three graded days. */
  readonly line: readonly LinePoint[];
  readonly categories: readonly CategoryGrade[];
  readonly missing: readonly MissingPiece[];
  /** How many more pieces are missing than those listed. */
  readonly more: number;
  readonly withAll: HandedIn | null;
}

const shownOf = ({ text, level }: { text: unknown; level: unknown }): Shown => ({
  text: textOf(text),
  level: numberOf(level) ?? 0,
});

export const readStudentCard = kept((classId: ClassId, studentId: StudentId): StudentCard => {
  const { grade, move, line, categories, missing } = studentCard(classId, studentId);
  const { pieces, more, withAll } = missing;
  return {
    grade: shownOf(grade),
    word: textOf(grade.word),
    move: move && { isUp: move.isUp, words: move.text },
    line,
    categories: categories.map(category => ({
      name: textOf(category.name),
      share: category.weight,
      grade: shownOf(category),
      fill: category.fill,
    })),
    missing: pieces.map(({ title, day, gain }) => ({ title: textOf(title), day: textOf(day), gain })),
    more,
    withAll: withAll && { words: withAll.name, grade: shownOf(withAll) },
  };
});
