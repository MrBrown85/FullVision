// What a class's work can be sorted by: its competencies, in their folders, and its modules.
import { cssColor } from '../shared/names-and-dates.ts';
import type { Fields } from '../layer/fields.ts';
import { kept } from './changes.ts';
import { shortHeadingOf } from './competencyNames.ts';
import type { ClassId, CompetencyId, FolderId, ModuleId } from './ids.ts';
import { layer } from './parts.ts';

interface Competency {
  readonly id: CompetencyId;
  /** Its short name where it has one. */
  readonly name: string;
}

interface Folder {
  readonly id: FolderId;
  readonly name: string;
  readonly competencies: readonly Competency[];
}

export interface ClassCompetencies {
  /** Only folders with something in them. */
  readonly folders: readonly Folder[];
  /** The competencies in no folder. */
  readonly loose: readonly Competency[];
}

export interface Module {
  readonly id: ModuleId;
  readonly name: string;
  readonly colour: string;
}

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
