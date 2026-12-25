// Making an assessment: what the form offers and starts with, and creating it. What is stored is what today's form stores
// for the same choices (teacher/page-assignments.ts, saveNewAssess): tests/new-assessment-same-as-today.test.js holds the
// two together.
import { may } from './access.ts';
import { readCategories } from './assessments.ts';
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import { readChoosable } from './choosable.ts';
import { readModules } from './competencies.ts';
import type { AssessmentId, ClassId, CompetencyId, RubricId } from './ids.ts';
import { toAssessmentId, toRubricId } from './ids.ts';
import './layer.ts';
import type { NewAssessment, NewScoring } from './assessmentFields.ts';
import { formScoring, storedFrom } from './assessmentFields.ts';
import { rubricScoredTagIds } from '../shared/calc.ts';
import {
  addedAssessmentTypes,
  ASSESSMENT_TYPE_MAX_LENGTH,
  ASSESSMENT_TYPES,
  ASSESSMENT_TYPES_RETIRED,
  assessmentTypeKey,
  assessmentTypeLabel,
  CORE_COMPETENCIES,
  courseOffersDibels,
} from '../shared/constants.ts';
import { getAssessments, saveAssessments } from '../shared/data-assessments.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';
import { getRubricById, getRubrics } from '../shared/data-rubrics.ts';
import { uid } from '../shared/data-utilities.ts';
import { COURSES, courseToday } from '../shared/data.ts';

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

export const readRubrics = kept((classId: ClassId): readonly Rubric[] =>
  listOf(getRubrics(classId)).map(row => {
    const { id, name, criteria } = fieldsOf(row);
    const scored = listOf(rubricScoredTagIds(fieldsOf(row)));
    const competencies = readChoosable(classId).filter(({ storedAs }) => scored.includes(storedAs));
    return {
      id: toRubricId(id),
      name: textOf(name),
      criteria: listOf(criteria).length,
      competencyIds: scored.length ? competencies.map(competency => competency.id) : null,
    };
  }),
);

const hasRubric = (classId: ClassId, { rubricId }: Fields): boolean =>
  Boolean(rubricId && getRubricById(classId, textOf(rubricId)));

/** The scoring of the assessment made last. */
function lastScoring(classId: ClassId, work: readonly Fields[]): NewScoring | null {
  const madeAt = (piece: Fields) => textOf(piece['created']);
  const live = work.filter(piece => !piece['deletedAt']);
  const last = live.reduce<Fields>((best, piece) => (madeAt(piece) >= madeAt(best) ? piece : best), {});
  if (!live.length) return null;
  const mode = formScoring(classId, last);
  if (mode === 'dibels') return offersDibels(classId) ? mode : null;
  return mode === 'competencies' && !readChoosable(classId).length ? null : mode;
}

/** The kinds of task every class is offered, and those kept only on work that has one. */
export const KINDS: readonly string[] = ASSESSMENT_TYPES;
export const OLD_KINDS: readonly string[] = ASSESSMENT_TYPES_RETIRED;
export const KIND_LENGTH = ASSESSMENT_TYPE_MAX_LENGTH;

/** "Oral", or "No Type" for ''. */
export const kindName = (kind: string): string => assessmentTypeLabel(kind);

/** A typed kind as it is stored. '' for none. */
export const cleanKind = (typed: string): string => assessmentTypeKey(typed);

export interface CoreChoice {
  readonly code: string;
  readonly name: string;
  readonly colour: string;
}

/** BC's Core Competencies, in their own order. */
export const CORE: readonly CoreChoice[] = CORE_COMPETENCIES.map(({ id, label, color }) => ({
  code: id,
  name: label,
  colour: color,
}));

/** Whether the class can take a reading benchmark: English Language Arts, and Social Studies 8. */
export const offersDibels = (classId: ClassId): boolean => courseOffersDibels(fieldsOf(fieldsOf(COURSES)[classId]));

/** The class's own day. Never kept: it changes with no change to the class. */
export const readToday = (classId: ClassId): string => courseToday(classId);

export const newAssessmentId = (): AssessmentId => toAssessmentId(uid());

export const readFormStart = kept((classId: ClassId): FormStart => {
  const work = listOf(getAssessments(classId)).map(fieldsOf);
  const assignedOn = (piece: Fields) => textOf(piece['dateAssigned']) || textOf(piece['date']);
  const [onRubric] = work
    .filter(piece => hasRubric(classId, piece))
    .sort((a, b) => assignedOn(b).localeCompare(assignedOn(a)));
  return {
    scoring: lastScoring(classId, work),
    lastRubricId: onRubric ? toRubricId(onRubric['rubricId']) : null,
    studentsSee: getReturnSettings(classId).student_page,
    ownKinds: addedAssessmentTypes(work),
  };
});

/** 'not found': it names something no longer in the class. A category lost on the way would change what it counts for. */
export type Created = 'created' | 'not allowed' | 'not found';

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

export interface AlsoNew {
  /** Only the teacher sees it, and it counts toward nothing, until it is assigned. */
  readonly isDraft?: boolean;
  /** What links it to its copies in other classes. */
  readonly copyGroup?: string;
}

/** Those made since the page opened, by the id they were made with: the server gives each another. */
const made = new Set<AssessmentId>();

/** Adds it to the class. It has a local id until the server has it. Asked again with the same id, it makes no other. */
export function createAssessment(classId: ClassId, work: NewAssessment, more: AlsoNew = {}): Created {
  if (made.has(work.id)) return 'created';
  if (!may(classId, 'edit')) return 'not allowed';
  if (!hasAll(classId, work)) return 'not found';
  const piece = {
    ...storedFrom(classId, work),
    id: work.id,
    type: 'summative',
    notes: '',
    created: new Date().toISOString(),
    ...(more.isDraft && { isDraft: true }),
    ...(more.copyGroup && { copyGroup: more.copyGroup }),
  };
  saveAssessments(classId, [...listOf(getAssessments(classId)), piece]);
  made.add(work.id);
  return 'created';
}
