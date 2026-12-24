// What a class's work can be sorted by: its competencies, in their folders, and its modules.
import { kept } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId, CompetencyId, FolderId, ModuleId } from './ids.ts';
import { toCompetencyId, toFolderId, toModuleId } from './ids.ts';
import './layer.ts';
import { getGroupedSections } from '../shared/data-learning-map.ts';
import { getModules } from '../shared/data-student-records.ts';
import { cssColor } from '../shared/data-utilities.ts';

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

function toCompetency(row: unknown): Competency {
  const { id, shortName, name } = fieldsOf(row);
  return { id: toCompetencyId(id), name: textOf(shortName) || textOf(name) };
}

export const readCompetencies = kept((classId: ClassId): ClassCompetencies => {
  const { groups, ungrouped } = fieldsOf(getGroupedSections(classId));
  const folders = listOf(groups).map(row => {
    const { group, sections } = fieldsOf(row);
    const { id, name } = fieldsOf(group);
    return {
      id: toFolderId(id),
      name: textOf(name) || 'Folder',
      competencies: listOf(sections).map(toCompetency),
    };
  });
  return { folders: folders.filter(f => f.competencies.length), loose: listOf(ungrouped).map(toCompetency) };
});

export const readModules = kept((classId: ClassId): readonly Module[] =>
  listOf(getModules(classId)).map(row => {
    const { id, name, color } = fieldsOf(row);
    return { id: toModuleId(id), name: textOf(name), colour: cssColor(color) };
  }),
);
