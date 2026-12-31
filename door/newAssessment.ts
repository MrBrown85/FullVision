// Making an assessment: what the form offers and starts with, and creating it.
import { addedAssessmentTypes, courseOffersDibels } from '../shared/constants.ts';
import { may } from './access.ts';
import type { NewAssessment, NewScoring } from './assessmentFields.ts';
import { formScoring, pieceFrom, storedFrom } from './assessmentFields.ts';
import { readCategories } from './assessments.ts';
import { kept } from './changes.ts';
import { readChoosable } from './choosable.ts';
import { readModules } from './competencies.ts';
import type { AssessmentId, ClassId, CompetencyId, RubricId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import { layer } from './parts.ts';
import { newestFirst } from '../layer/when.ts';

export { cleanKind, CORE, KIND_LENGTH, kindName, KINDS, OLD_KINDS } from '../data-api/taskKinds.ts';

/** What a new assessment starts with, from the class's last ones. */
export interface FormStart {
  /** Null with no work yet, or when the last was scored in a way the form doesn't offer. */
  readonly scoring: NewScoring | null;
  readonly lastRubricId: RubricId | null;
  /** The class's Student Page is on, so students read the title, the description and the dates. */
  readonly studentsSee: boolean;
  /** The kinds of task the teacher has added in this class. */
  readonly ownKinds: readonly string[];
}

export interface Rubric {
  readonly id: RubricId;
  readonly name: string;
  readonly criteria: number;
  /** The competencies it scores, which the assessment then has. Null when it scores none. */
  readonly competencyIds: readonly CompetencyId[] | null;
}

export interface CoreChoice {
  readonly code: string;
  readonly name: string;
  readonly colour: string;
}

/** 'not found': it names something no longer in the class. A category lost on the way would change what it counts for. */
export type Created = 'created' | 'not allowed' | 'not found';

export interface AlsoNew {
  /** Only the teacher sees it, and it counts toward nothing, until it is assigned. */
  readonly isDraft?: boolean;
  /** What links it to its copies in other classes. */
  readonly copyGroup?: string;
}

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
