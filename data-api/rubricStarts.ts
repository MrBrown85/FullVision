// What a new rubric can start from beside a blank one: the BC six-point scale and the English 12 scoring guides, in
// classes that are offered them (shared/rubric-scale.ts).
import { kept } from './changes.ts';
import { fieldsOf } from './check.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { COURSES } from '../shared/data.ts';
import { RubricScale } from '../shared/rubric-scale.ts';
import type { WholeRubric } from './wholeRubric.ts';
import { newBoxId, toWhole } from './wholeRubric.ts';

export interface ScoringGuide {
  readonly key: string;
  /** "English 12: Composition" */
  readonly name: string;
  readonly about: string;
}

/** None outside English and Social Studies. */
export const readGuides = kept((classId: ClassId): readonly ScoringGuide[] =>
  RubricScale.courseOffersGuides(fieldsOf(fieldsOf(COURSES)[classId]))
    ? RubricScale.templates().map(({ key, name, help }) => ({ key, name, about: help }))
    : [],
);

/** A guide with its words and boxes written in, or with '' the six levels and one criterion with no words. */
export function sixPointRubric(key: string): WholeRubric {
  const rubric = toWhole(RubricScale.fromTemplate(key, () => String(newBoxId())));
  return key ? rubric : { ...rubric, name: '' };
}
