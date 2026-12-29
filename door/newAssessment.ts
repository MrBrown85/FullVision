// Making an assessment: what the form offers and starts with, and creating it.
import type { AlsoNew, Created, FormStart, Rubric } from '../data-api/newAssessment.ts';
import { addedAssessmentTypes, courseOffersDibels } from '../shared/constants.ts';
import { may } from './access.ts';
import { formScoring, pieceFrom, storedFrom } from './assessmentFields.ts';
import type { NewAssessment, NewScoring } from './assessmentFields.ts';
import { readCategories } from './assessments.ts';
import { kept } from './changes.ts';
import { readChoosable } from './choosable.ts';
import { readModules } from './competencies.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import { layer } from './parts.ts';
import { newestFirst } from '../layer/when.ts';

export { cleanKind, CORE, KIND_LENGTH, kindName, KINDS, OLD_KINDS } from '../data-api/newAssessment.ts';
export type { AlsoNew, CoreChoice, Created, FormStart, Rubric } from '../data-api/newAssessment.ts';

export const readRubrics = kept((classId: ClassId): readonly Rubric[] =>
  layer()
    .rubrics.list(classId)
    .map(({ id, name, rows, competencies }) => {
      const scored = [...rows.flatMap(row => row.competencies), ...competencies];
      const own = readChoosable(classId).flatMap(({ id: one }) => (scored.includes(one) ? one : []));
      return { id, name, criteria: rows.length, competencyIds: scored.length ? own : null };
    }),
);

/** Whether the class can take a reading benchmark: English Language Arts, and Social Studies 8. */
export const offersDibels = (classId: ClassId): boolean =>
  courseOffersDibels({ curriculumTags: [...(layer().things.read(classId, 'class', classId)?.courses ?? [])] });

/** The class's own day. Never kept: it changes with no change to the class. */
export const readToday = (classId: ClassId): string => layer().today(classId);

export const newAssessmentId = (): AssessmentId => toAssessmentId(crypto.randomUUID());

/** The scoring of the assessment made last. */
function lastScoring(classId: ClassId): NewScoring | null {
  const work = layer().work.list(classId);
  const [last] = [...work].sort((one, other) => newestFirst(one.madeAt, other.madeAt));
  if (!last) return null;
  const mode = formScoring(classId, { ...last });
  if (mode === 'dibels') return offersDibels(classId) ? mode : null;
  return mode === 'competencies' && !readChoosable(classId).length ? null : mode;
}

export const readFormStart = kept((classId: ClassId): FormStart => {
  const work = layer().work.list(classId);
  const [onRubric] = work
    .filter(({ rubric }) => rubric)
    .sort((one, other) => other.assigned.localeCompare(one.assigned));
  return {
    scoring: lastScoring(classId),
    lastRubricId: onRubric?.rubric ?? null,
    studentsSee: Boolean(layer().things.read(classId, 'class', classId)?.studentPage),
    ownKinds: addedAssessmentTypes(work.map(({ kind }) => ({ evidenceType: kind }))),
  };
});

/** Whether the class still has everything it names. */
export function hasAll(
  classId: ClassId,
  { categoryId, moduleId, scoring, rubricId, competencyIds }: NewAssessment,
): boolean {
  const has = <Id>(rows: readonly { readonly id: Id }[], id: Id | null) => !id || rows.some(row => row.id === id);
  return (
    has(readCategories(classId), categoryId) &&
    has(readModules(classId), moduleId) &&
    (scoring !== 'rubric' || has(readRubrics(classId), rubricId)) &&
    competencyIds.every(id => has(readChoosable(classId), id))
  );
}

/** Those made since the page opened. */
const made = new Set<AssessmentId>();

/** Adds it to the class. Asked again with the same id, it makes no other. */
export function createAssessment(classId: ClassId, work: NewAssessment, more: AlsoNew = {}): Created {
  if (made.has(work.id)) return 'created';
  if (!may(classId, 'edit')) return 'not allowed';
  if (!hasAll(classId, work)) return 'not found';
  // Its place is the layer's to give: after the rest of its module.
  const { position: _none, ...fields } = pieceFrom(storedFrom(classId, work));
  const { isDraft = false, copyGroup = null } = more;
  if (!layer().work.make(classId, { ...fields, id: work.id, isDraft, copyGroup })) return 'not found';
  made.add(work.id);
  return 'created';
}
