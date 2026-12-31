// How the teacher keeps their Gradebook, saved with their account and so the same on every device.
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';

/** How the Competencies view shows work marked on a rubric: a column for each criterion, or for each competency. */
export type RubricColumns = 'criteria' | 'competencies';

const read = (key: string) => layer().own?.choice(key) ?? null;

const keep = (key: string, put: string | number | null): void => void layer().own?.choose(key, put);

/** On until they turn it off. */
export const readNewestFirst = (): boolean => read('gb_newestFirst') !== '0';

export const setNewestFirst = (newestFirst: boolean): void => keep('gb_newestFirst', newestFirst ? '1' : '0');

const readSize = (key: string): number | null => Number(read(key)) || null;

/** The width they dragged the names to. Null: as wide as the longest name needs. */
export const readNamesWidth = (): number | null => readSize('gb_nameWidth');

export const setNamesWidth = (width: number | null): void => keep('gb_nameWidth', width);

/** The height they dragged the titles to. Null: as tall as the longest title needs. */
export const readTitlesHeight = (): number | null => readSize('gb_headerHeight');

export const setTitlesHeight = (height: number | null): void => keep('gb_headerHeight', height);

export const readRubricColumns = (classId: ClassId): RubricColumns =>
  read(`gb_rubricColumns_${classId}`) === 'competencies' ? 'competencies' : 'criteria';

export const setRubricColumns = (classId: ClassId, columns: RubricColumns): void =>
  keep(`gb_rubricColumns_${classId}`, columns);
