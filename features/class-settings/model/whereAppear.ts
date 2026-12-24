// Where These Appear: for each of a competency's words, the page a reader meets them on.
import type { ClassCompetency, ClassMap } from '../../../data-api/classMap.ts';
import { readClassMap } from '../../../data-api/classMap.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readLevelWords } from '../../../data-api/levelWords.ts';

export const PLACES = [
  {
    id: 'title',
    name: 'Title',
    where: 'Report card',
    about: 'The competency’s name on report cards and throughout FullVision.',
  },
  { id: 'code', name: 'Code', where: 'Gradebook', about: 'Labels the competency’s column in the gradebook.' },
  {
    id: 'words',
    name: 'Curricular Competency',
    where: 'Gradebook',
    about: 'Appears when you point at the column’s code.',
  },
  {
    id: 'iCan',
    name: 'I Can Statements',
    where: 'Report card',
    about: 'The first one prints as a next step on report cards.',
  },
] as const;
export type WordsPlace = 'title' | 'code' | 'words' | 'iCan';

/** The competency, then up to three beside it, for the pictures. */
export const drawnWith = (map: ClassMap, competency: ClassCompetency): readonly ClassCompetency[] => [
  competency,
  ...map.competencies.filter(({ id, folder }) => id !== competency.id && folder === competency.folder).slice(0, 3),
];
/** Sample levels for the four, as the pictures show them. */
export const SAMPLES = [3, 2, 4, 3] as const;

export interface WherePlace {
  readonly id: WordsPlace;
  readonly name: string;
  readonly at: string;
  readonly about: string;
}
export interface DrawnCompetency {
  readonly code: string;
  readonly name: string;
  /** A sample level: 3, "Proficient". */
  readonly level: number;
  readonly levelName: string;
}
export interface WhereNow {
  readonly places: readonly WherePlace[];
  /** The competency first. */
  readonly drawn: readonly DrawnCompetency[];
}

/** All of it at once, for the Mac app. */
export function readWhereNow(classId: ClassId, competency: ClassCompetency): WhereNow {
  const levels = readLevelWords(classId, competency.id);
  return {
    places: PLACES.map(({ id, name, where, about }) => ({ id, name, at: where, about })),
    drawn: drawnWith(readClassMap(classId), competency).map(({ code, name }, at) => {
      const level = SAMPLES[at] ?? 3;
      return { code, name, level, levelName: levels.find(each => each.level === level)?.name ?? '' };
    }),
  };
}
