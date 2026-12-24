// New Class: what a class made from BC courses, or from none, starts with, and the one half made, kept on this device.
import { fieldsOf, textOf } from './check.ts';
import type { GradingStyle } from './classes.ts';
import type { Method } from './gradingSetup.ts';
import { styleFor } from './gradingSetup.ts';
import './layer.ts';
import { BC_LETTER_BAND_PERCENTS, DEFAULT_GRADING_SCALE } from '../shared/constants.ts';
import { buildLearningMapFromTags, curriculumGradingDefaults } from '../shared/data-curriculum-index.ts';
import { getCourseConfig, saveCourseConfig } from '../shared/data-config-settings.ts';
import { withFreshLearningMapIds } from '../shared/data-learning-map.ts';
import { _safeLSSet, _safeParseLS } from '../shared/data-local-copies.ts';
import type { NewClassAnswer } from './makeClass.ts';
import { makeClass, makeOnce, mapSaver, needsConnection, refusedClass } from './makeClass.ts';
import type { TermDates } from './termDates.ts';
import { numberTerms, termsError } from './termDates.ts';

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

/** Letters from grade 10, and proficiency before it. */
export const styleOfGrade = (grade: string): GradingStyle => styleFor(grade);
/** A class that shows letters starts on the BC letter bands. */
export const startsOnBands = (grade: string): boolean => styleFor(grade) === 'letter';

/** Exactly the terms shown, none included. One course counts its folders as one; several count equally. */
function settingsOf({ grade, method, newer, terms, courses }: NewClass) {
  const isLetter = startsOnBands(grade);
  const rows = numberTerms(terms).map(({ number, name, starts, ends }) => ({
    ordinal: number,
    label: name,
    starts_on: starts,
    ends_on: ends,
  }));
  return {
    calcMethod: method,
    decayWeight: newer / 100,
    levelOrder: isLetter ? 'desc' : 'asc',
    reportingTerms: rows,
    ...(isLetter && {
      gradingScale: {
        boundaries: structuredClone(DEFAULT_GRADING_SCALE.boundaries),
        percents: { ...BC_LETTER_BAND_PERCENTS },
        labels: null,
      },
    }),
    ...(courses.length && curriculumGradingDefaults([...courses])),
  };
}

/** Pressed again while it is on its way, it is the same class. */
export function createClass(wanted: NewClass): Promise<NewClassAnswer> {
  const { courses, skipped, grade, block, style, method, newer } = wanted;
  const name = wanted.name.trim();
  if (!name) return Promise.resolve(refusedClass('blank name'));
  if (termsError(numberTerms(wanted.terms))) return Promise.resolve(refusedClass('terms'));
  if (needsConnection()) return Promise.resolve(refusedClass('needs connection'));
  const row = {
    name,
    block,
    gradeLevel: grade,
    description: '',
    lateWorkPolicy: null,
    gradingSystem: style,
    calcMethod: method,
    decayWeight: newer / 100,
  };
  // New rows for this class: another made from the same course has its own.
  const saveMap = courses.length
    ? mapSaver(withFreshLearningMapIds(buildLearningMapFromTags([...courses], { skip: [...skipped] })))
    : null;
  const save = (id: string) => saveCourseConfig(id, { ...fieldsOf(getCourseConfig(id)), ...settingsOf(wanted) });
  return makeOnce(`new|${JSON.stringify(wanted)}`, () => makeClass(row, { save, saveMap, courses }));
}

const KEPT = 'gb-new-class';

/** The one half made, as New Class keeps it. '' for none. */
export const readHalfMade = (): string => textOf(_safeParseLS(KEPT, ''));
export const keepHalfMade = (half: string): void => void _safeLSSet(KEPT, JSON.stringify(half));
