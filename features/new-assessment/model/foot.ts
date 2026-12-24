// The line at the foot of the form: what the work counts toward, as it is filled in.
import { readCategories } from '../../../data-api/assessments.ts';
import { readChoosable } from '../../../data-api/choosable.ts';
import { readTerms } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { AssessmentDraft } from './draft.ts';
import { countsTowardNone, needsCategory } from './draft.ts';

export interface CountsToward {
  /** Said in bold, before the rest. */
  readonly strong: string;
  readonly rest: string;
}

export function countsToward(classId: ClassId, draft: AssessmentDraft): CountsToward {
  if (draft.scoring === 'dibels') return { strong: 'Counts toward no grade.', rest: '' };
  if (needsCategory(classId, draft)) return { strong: 'Needs a category', rest: 'to count toward the grade.' };
  const category = readCategories(classId).find(({ id }) => id === draft.categoryId);
  const codes = readChoosable(classId).flatMap(({ id, code }) => (draft.competencyIds.includes(id) ? code : []));
  const terms = draft.assigned ? readTerms(classId) : [];
  const term = terms.find(({ starts, ends }) => draft.assigned >= starts && draft.assigned <= ends);
  const parts = [
    category && `${category.name} (${category.weight}%)`,
    codes.join(', '),
    terms.length > 0 && (term?.name ?? 'In no reporting term'),
  ].filter(Boolean);
  if (countsTowardNone(classId, draft)) {
    const rest = ['so it counts toward no proficiency.', parts.join(' · ')].filter(Boolean).join(' ');
    return { strong: 'No competency is chosen,', rest };
  }
  return parts.length ? { strong: 'Counts toward', rest: parts.join(' · ') } : { strong: '', rest: '' };
}
