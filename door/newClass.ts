// New Class: what a class made from BC courses, or from none, starts with, and the one half made, kept on this device.
import type { NewClass } from '../data-api/newClass.ts';
import { startsOnBands } from '../data-api/newClass.ts';
import { stored, toScale } from '../data-api/percentSetup.ts';
import type { Fields } from '../layer/fields.ts';
import { BC_LETTER_BAND_PERCENTS, DEFAULT_GRADING_SCALE } from '../shared/constants.ts';
import { buildLearningMapFromTags, curriculumGradingDefaults } from '../shared/data-curriculum-index.ts';
import { keepHere, readHere } from './device.ts';
import type { NewClassAnswer } from './makeClass.ts';
import { makeOnce, needsConnection, refusedClass } from './makeClass.ts';
import { rowsFromBank } from './mapRows.ts';
import { numberTerms, termsError } from './termDates.ts';

export { startsOnBands, styleOfGrade } from '../data-api/newClass.ts';
export type * from '../data-api/newClass.ts';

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
      scale: { ...stored(toScale({ ...DEFAULT_GRADING_SCALE, percents: BC_LETTER_BAND_PERCENTS })), labels: null },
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
