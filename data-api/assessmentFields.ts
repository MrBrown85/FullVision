// What the assessment form fills in, as the data layer stores it, and back. What is stored is what today's form stores for
// the same choices (teacher/page-assignments.ts, saveNewAssess; teacher/assign-past.ts, saveEditAssess):
// tests/new-assessment-same-as-today.test.js holds the two together.
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, CategoryId, ClassId, CompetencyId, ModuleId, RubricId, StudentId } from './ids.ts';
import { toAssessmentId, toCategoryId, toModuleId, toRubricId, toStudentId } from './ids.ts';
import './layer.ts';
import { getAssessmentWeight } from '../shared/calc.ts';
import { assessmentTypeKey, COMPLETE_MAX_POINTS } from '../shared/constants.ts';
import { _coreCompetencyIdsOf, getAssessments, saveAssessments } from '../shared/data-assessments.ts';
import { getRubricById } from '../shared/data-rubrics.ts';
import { courseToday } from '../shared/data.ts';
import { readChoosable } from './choosable.ts';

/** Competencies is a level on each competency, with no rubric. It is stored as Rubric is, with none chosen. Dibels is a
    reading benchmark, which counts toward no grade. */
export type NewScoring = 'rubric' | 'points' | 'complete' | 'competencies' | 'dibels';

export type Way = 'individual' | 'pair' | 'group';

/** Who does it, and with whom. */
export interface WorkTogether {
  readonly way: Way;
  readonly leftOut: readonly StudentId[];
  /** Kept while another way is chosen, as `groups` is, until it is saved. */
  readonly pairs: readonly (readonly StudentId[])[];
  readonly groups: readonly (readonly StudentId[])[];
  readonly groupCount: number;
}

/** Everything the form fills in but Max Points, which it holds as typed. */
export interface AssessmentChoices {
  /** From `newAssessmentId`, once for each form. */
  readonly id: AssessmentId;
  readonly title: string;
  readonly description: string;
  readonly categoryId: CategoryId | null;
  readonly moduleId: ModuleId | null;
  /** Days as YYYY-MM-DD. With '' it is assigned today, and has no due date. */
  readonly assigned: string;
  readonly due: string;
  readonly scoring: NewScoring;
  /** For Rubric alone. */
  readonly rubricId: RubricId | null;
  readonly competencyIds: readonly CompetencyId[];
  /** What kind of task it is: "written", or a word of the teacher's own. Only the teacher sees it. */
  readonly kind: string;
  /** Codes of the Core Competencies. They count toward no grade. */
  readonly core: readonly string[];
  /** How many times it counts. */
  readonly factor: number;
  /** Students see their points times the Factor. */
  readonly showsFactored: boolean;
  readonly together: WorkTogether;
}

export interface NewAssessment extends AssessmentChoices {
  /** For points alone. */
  readonly outOf: number | null;
}

/** What `kind` starts as. */
export const FIRST_KIND = 'written';

export const ALONE: WorkTogether = { way: 'individual', leftOut: [], pairs: [], groups: [], groupCount: 4 };

/** Showing the factored score means something only for points that count other than once. */
export const mayShowFactored = ({ scoring, factor }: Pick<AssessmentChoices, 'scoring' | 'factor'>): boolean =>
  scoring === 'points' && factor !== 1;

function scoredAs({ scoring, outOf }: NewAssessment): Fields {
  if (scoring === 'points') return { scoreMode: 'points', maxPoints: outOf };
  if (scoring === 'complete') return { scoreMode: 'complete', maxPoints: COMPLETE_MAX_POINTS };
  return scoring === 'dibels' ? { scoreMode: 'dibels' } : {};
}

function togetherAs({ way, leftOut, pairs, groups, groupCount }: WorkTogether): Fields {
  return {
    ...(way !== 'individual' && { collaboration: way }),
    ...(leftOut.length && { excludedStudents: [...leftOut] }),
    ...(way === 'pair' && pairs.length && { pairs: pairs.map(pair => [...pair]) }),
    ...(way === 'group' && groups.length && { groups: groups.map(group => [...group]) }),
    ...(way === 'group' && { groupCount }),
  };
}

/** The fields the form fills in, as they are stored. One left out is stored as nothing. */
export function storedFrom(classId: ClassId, work: NewAssessment): Fields {
  const { categoryId, moduleId, rubricId, due, scoring, factor } = work;
  const date = work.assigned || courseToday(classId);
  return {
    title: work.title.trim(),
    date,
    dateAssigned: date,
    // In their folders' order, where today's form has the class's own. No screen can make the two differ.
    tagIds: readChoosable(classId)
      .filter(({ id }) => work.competencyIds.includes(id))
      .map(({ storedAs }) => storedAs),
    evidenceType: work.kind,
    description: work.description.trim(),
    ...(categoryId && { categoryId, category_id: categoryId }),
    ...(due && { dueDate: due }),
    ...(moduleId && { moduleId }),
    ...(scoring === 'rubric' && rubricId && { rubricId }),
    ...(work.core.length && { coreCompetencyIds: _coreCompetencyIdsOf([...work.core]) }),
    ...(factor !== 1 && { weight: factor }),
    ...(work.showsFactored && mayShowFactored(work) && { studentsSeeFactored: true }),
    ...togetherAs(work.together),
    ...scoredAs(work),
  };
}

/** How the form names a piece's scoring. One whose rubric is gone is scored on its competencies, as its card says. */
export function formScoring(classId: ClassId, piece: Fields): NewScoring {
  const mode = oneOf(piece['scoreMode'], ['points', 'complete', 'dibels']);
  if (mode) return mode;
  return piece['rubricId'] && getRubricById(classId, textOf(piece['rubricId'])) ? 'rubric' : 'competencies';
}

const lists = (value: unknown) => listOf(value).map(list => listOf(list).map(toStudentId));

function togetherOf(piece: Fields): WorkTogether {
  const groupCount = numberOf(piece['groupCount']) || ALONE.groupCount;
  const groups = lists(piece['groups']);
  // An emptied group can drop out, a withdrawn student's for one: the count is kept.
  const lost = groups.length ? Math.max(0, groupCount - groups.length) : 0;
  return {
    way: oneOf(piece['collaboration'], ['pair', 'group']) ?? 'individual',
    leftOut: listOf(piece['excludedStudents']).map(toStudentId),
    pairs: lists(piece['pairs']),
    groups: [...groups, ...Array.from({ length: lost }, () => [])],
    groupCount,
  };
}

/** A piece as the form shows it, wherever in the class it is: a Draft too. Null when it is gone. */
export function readWork(classId: ClassId, id: AssessmentId): NewAssessment | null {
  const piece = storedPiece(classId, id);
  if (!piece) return null;
  const tags = listOf(piece['tagIds']);
  const category = piece['categoryId'] || piece['category_id'];
  return {
    id: toAssessmentId(piece['id']),
    title: textOf(piece['title']),
    description: textOf(piece['description']),
    categoryId: category ? toCategoryId(category) : null,
    moduleId: piece['moduleId'] ? toModuleId(piece['moduleId']) : null,
    assigned: textOf(piece['dateAssigned']) || textOf(piece['date']),
    due: textOf(piece['dueDate']),
    scoring: formScoring(classId, piece),
    outOf: numberOf(piece['maxPoints']),
    rubricId: piece['rubricId'] ? toRubricId(piece['rubricId']) : null,
    competencyIds: readChoosable(classId).flatMap(({ id: one, storedAs }) => (tags.includes(storedAs) ? one : [])),
    kind: assessmentTypeKey(piece['evidenceType']),
    core: listOf(piece['coreCompetencyIds']).map(textOf),
    factor: getAssessmentWeight(piece),
    showsFactored: Boolean(piece['studentsSeeFactored']),
    together: togetherOf(piece),
  };
}

/** One piece as the data layer keeps it, a Draft too. */
export function storedPiece(classId: ClassId, id: AssessmentId): Fields | null {
  const row = listOf(getAssessments(classId)).find(each => fieldsOf(each)['id'] === id);
  return row ? fieldsOf(row) : null;
}

/** Puts these fields in place of the ones it has. */
export const writePiece = (classId: ClassId, id: AssessmentId, fields: Fields): void =>
  saveAssessments(
    classId,
    listOf(getAssessments(classId)).map(row => (fieldsOf(row)['id'] === id ? { ...fields } : row)),
  );
