// What a class's work can be sorted by: its competencies, in their folders, and its modules.
import type { ClassCompetencies, Module } from '../data-api/competencies.ts';
import { cssColor } from '../shared/data-utilities.ts';
import type { Fields } from '../layer/fields.ts';
import { kept } from './changes.ts';
import { shortHeadingOf } from './competencyNames.ts';
import type { ClassId, CompetencyId } from './ids.ts';
import { layer } from './parts.ts';

export type { ClassCompetencies, Module } from '../data-api/competencies.ts';

const asShown = (competency: Fields<'competency'> & { readonly id: CompetencyId }) => ({
  id: competency.id,
  name: shortHeadingOf(competency),
});

export const readCompetencies = kept((classId: ClassId): ClassCompetencies => {
  const { things } = layer();
  const all = things.list(classId, 'competency');
  const folders = things.list(classId, 'folder').map(({ id, name }) => ({
    id,
    name,
    competencies: all.filter(({ folder }) => folder === id).map(asShown),
  }));
  const isIn = (folder: string | null): boolean => folders.some(({ id }) => id === folder);
  return {
    folders: folders.filter(({ competencies }) => competencies.length),
    loose: all.filter(({ folder }) => !isIn(folder)).map(asShown),
  };
});

export const readModules = kept((classId: ClassId): readonly Module[] =>
  layer()
    .things.list(classId, 'unit')
    .map(({ id, name, colour }) => ({ id, name, colour: cssColor(colour) })),
);
