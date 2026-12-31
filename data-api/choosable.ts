// The competencies an assessment can be linked to.
import { cssColor } from '../shared/names-and-dates.ts';
import { kept } from './changes.ts';
import { readCompetencies } from './competencies.ts';
import type { ClassId, CompetencyId, LinkedTagId } from './ids.ts';
import { toCompetencyId, toLinkedTagId } from './ids.ts';
import { layer } from './parts.ts';

/** A competency an assessment can be linked to, in its folder's order. */
export interface Choosable {
  readonly id: CompetencyId;
  readonly storedAs: LinkedTagId;
  readonly code: string;
  readonly name: string;
  readonly wording: string;
  readonly colour: string;
}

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
