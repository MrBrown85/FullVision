// New Class: what a class made from BC courses, or from none, starts with, and the one half made, kept on this device.
import { startsOnBands } from '../data-api/gradeStyle.ts';
import { stored, toScale } from './percentSetup.ts';
import type { Fields } from '../layer/fields.ts';
import { BC_PERCENTS, USUAL } from '../layer/grades/scale.ts';
import { buildLearningMapFromTags, curriculumGradingDefaults } from '../shared/data-curriculum-index.ts';
import { keepHere, readHere } from './device.ts';
import type { NewClassAnswer } from './makeClass.ts';
import { makeOnce, needsConnection, refusedClass } from './makeClass.ts';
import { rowsFromBank } from './mapRows.ts';
import type { TermDates } from './termDates.ts';
import { numberTerms, termsError } from './termDates.ts';
import type { GradingStyle } from './classes.ts';
import type { Method } from './gradingSetup.ts';

export { startsOnBands, styleOfGrade } from '../data-api/gradeStyle.ts';

export interface NewClass {
  readonly name: string;
  readonly block: string;
  readonly grade: string;
  readonly style: GradingStyle;
  readonly method: Method;
  /** How much a newer score counts in a Decaying Average, as a percent. */
  readonly newer: number;
  readonly terms: readonly TermDates[];
  /** BC courses, by their short names in the bank. Empty for a class of the teacher's own. */
  readonly courses: readonly string[];
  /** The bank's competencies left out, by their `key`. */
  readonly skipped: readonly string[];
}

/** Exactly the terms shown, none included. One course counts its folders as one; several count equally. */
function fieldsOf(wanted: NewClass): Partial<Fields<'class'>> {
  const { name, block, grade, style, method, newer, terms, courses } = wanted;
  const isLetter = startsOnBands(grade);
  const defaults = curriculumGradingDefaults([...courses]);
  return {
    name: name.trim(),
    block: block || null,
    grade: grade || null,
    gradingStyle: style,
    method,
    decay: newer / 100,
    levelOrder: isLetter ? 'desc' : 'asc',
    terms: numberTerms(terms),
    courses,
    ...(isLetter && {
      scale: { ...stored(toScale({ ...USUAL, percents: BC_PERCENTS })), labels: null },
    }),
    ...(courses.length && { foldersAsOne: defaults.foldersCountAsOne, coursesEqual: defaults.coursesCountEqually }),
  };
}

/** Pressed again while it is on its way, it is the same class. */
export function createClass(wanted: NewClass): Promise<NewClassAnswer> {
  if (!wanted.name.trim()) return Promise.resolve(refusedClass('blank name'));
  if (termsError(numberTerms(wanted.terms))) return Promise.resolve(refusedClass('terms'));
  if (needsConnection()) return Promise.resolve(refusedClass('needs connection'));
  return makeOnce(`new|${JSON.stringify(wanted)}`, () => ({
    own: fieldsOf(wanted),
    categories: [],
    map: rowsFromBank(buildLearningMapFromTags([...wanted.courses], { skip: [...wanted.skipped] })),
  }));
}

const KEPT = 'fv-new-class';

/** The one half made, as New Class keeps it. '' for none. */
export const readHalfMade = (): string => readHere(KEPT) ?? '';

export const keepHalfMade = (half: string): void => keepHere(KEPT, half);
