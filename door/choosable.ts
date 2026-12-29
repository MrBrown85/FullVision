// The competencies an assessment can be linked to.
import type { Choosable } from '../data-api/choosable.ts';
import { cssColor } from '../shared/data-utilities.ts';
import { kept } from './changes.ts';
import { readCompetencies } from './competencies.ts';
import type { ClassId } from './ids.ts';
import { toCompetencyId, toLinkedTagId } from './ids.ts';
import { layer } from './parts.ts';

export type { Choosable } from '../data-api/choosable.ts';

export const readChoosable = kept((classId: ClassId): readonly Choosable[] => {
  const { folders, loose } = readCompetencies(classId);
  return [...folders.flatMap(({ competencies }) => competencies), ...loose].flatMap(({ id }) => {
    const own = layer().things.read(classId, 'competency', toCompetencyId(id));
    if (!own) return [];
    return {
      id: own.id,
      storedAs: toLinkedTagId(own.id),
      code: own.code || own.name,
      name: own.name,
      wording: own.words || own.source || own.name,
      colour: cssColor(own.colour),
    };
  });
});
