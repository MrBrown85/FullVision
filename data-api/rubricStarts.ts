// What a new rubric can start from beside a blank one: the BC six-point scale and the English 12 scoring guides, in
// classes that are offered them (shared/rubric-scale.ts).
import { RubricScale } from '../shared/rubric-scale.ts';
import { kept } from './changes.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';
import type { WholeRubric } from './wholeRubric.ts';
import { newBoxId, toWhole } from './wholeRubric.ts';

export interface ScoringGuide {
  readonly key: string;
  /** "English 12: Composition" */
  readonly name: string;
  readonly about: string;
}

/** None outside English and Social Studies. */
export const readGuides = kept((classId: ClassId): readonly ScoringGuide[] => {
  const courses = layer().things.read(classId, 'class', classId)?.courses ?? [];
  if (!RubricScale.courseOffersGuides({ curriculumTags: [...courses] })) return [];
  return RubricScale.templates().map(({ key, name, help }) => ({ key, name, about: help }));
});

/** A guide with its words and boxes written in, or with '' the six levels and one criterion with no words. */
export function sixPointRubric(key: string): WholeRubric {
  const rubric = toWhole(RubricScale.fromTemplate(key, newBoxId));
  return key ? rubric : { ...rubric, name: '' };
}
