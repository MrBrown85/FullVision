// How the teacher keeps their Gradebook, saved with their account and so the same on every device.
import { numberOf } from './check.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { getViewPref, saveViewPref } from '../shared/data-term-ratings.ts';

/** On until they turn it off. */
export const readNewestFirst = (): boolean => getViewPref('gb_newestFirst') !== '0';

export const setNewestFirst = (newestFirst: boolean): void => saveViewPref('gb_newestFirst', newestFirst ? '1' : '0');

const readSize = (name: string): number | null => numberOf(Number(getViewPref(name))) || null;

/** The width they dragged the names to. Null: as wide as the longest name needs. */
export const readNamesWidth = (): number | null => readSize('gb_nameWidth');

export const setNamesWidth = (width: number | null): void => saveViewPref('gb_nameWidth', width);

/** The height they dragged the titles to. Null: as tall as the longest title needs. */
export const readTitlesHeight = (): number | null => readSize('gb_headerHeight');

export const setTitlesHeight = (height: number | null): void => saveViewPref('gb_headerHeight', height);

/** How the Competencies view shows work marked on a rubric: a column for each criterion, or for each competency. */
export type RubricColumns = 'criteria' | 'competencies';

export const readRubricColumns = (classId: ClassId): RubricColumns =>
  getViewPref(`gb_rubricColumns_${classId}`) === 'competencies' ? 'competencies' : 'criteria';

export const setRubricColumns = (classId: ClassId, columns: RubricColumns): void =>
  saveViewPref(`gb_rubricColumns_${classId}`, columns);
