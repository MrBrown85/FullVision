// The competencies an assessment can be linked to.
import { kept } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import { readCompetencies } from './competencies.ts';
import type { ClassId, CompetencyId } from './ids.ts';
import { toCompetencyId } from './ids.ts';
import './layer.ts';
import { getSections } from '../shared/data-learning-map.ts';
import { cssColor } from '../shared/data-utilities.ts';

/** A competency an assessment can be linked to, in its folder's order. */
export interface Choosable {
  readonly id: CompetencyId;
  /** The tag an assessment stores for it, which is not always its own id. */
  readonly storedAs: string;
  readonly code: string;
  readonly name: string;
  readonly wording: string;
  readonly colour: string;
}

export const readChoosable = kept((classId: ClassId): readonly Choosable[] => {
  const { folders, loose } = readCompetencies(classId);
  const sections = new Map(listOf(getSections(classId)).map(row => [fieldsOf(row)['id'], fieldsOf(row)]));
  return [...folders.flatMap(({ competencies }) => competencies), ...loose].flatMap(({ id, name }) => {
    const section = fieldsOf(sections.get(id));
    const tag = fieldsOf(listOf(section['tags'])[0]);
    if (!tag['id']) return [];
    return {
      id: toCompetencyId(id),
      storedAs: textOf(tag['id']),
      code: textOf(tag['code']) || textOf(tag['id']),
      name: textOf(tag['label']) || textOf(tag['shortName']) || name,
      wording: textOf(tag['text']) || textOf(tag['source_text']) || textOf(section['name']),
      colour: cssColor(section['color']),
    };
  });
});
