// Making an assessment: what the form offers and starts with, and creating it. What is stored is what today's form stores
// for the same choices (teacher/page-assignments.ts, saveNewAssess): tests/new-assessment-same-as-today.test.js holds the
// two together.
import { may } from './access.ts';
import { readCategories } from './assessments.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import { readCompetencies, readModules } from './competencies.ts';
import type { AssessmentId, CategoryId, ClassId, CompetencyId, ModuleId, RubricId } from './ids.ts';
import { toAssessmentId, toCompetencyId, toRubricId } from './ids.ts';
import './layer.ts';
import { rubricScoredTagIds } from '../shared/calc.ts';
import { COMPLETE_MAX_POINTS } from '../shared/constants.ts';
import { getAssessments, saveAssessments } from '../shared/data-assessments.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';
import { getSections } from '../shared/data-learning-map.ts';
import { getRubricById, getRubrics } from '../shared/data-rubrics.ts';
import { cssColor, uid } from '../shared/data-utilities.ts';
import { courseToday } from '../shared/data.ts';

/** Competencies is a level on each competency, with no rubric. It is stored as Rubric is, with none chosen. */
export type NewScoring = 'rubric' | 'points' | 'complete' | 'competencies';

export interface NewAssessment {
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
  /** For points alone. */
  readonly outOf: number | null;
  /** For Rubric alone. */
  readonly rubricId: RubricId | null;
  readonly competencyIds: readonly CompetencyId[];
}

/** What a new assessment starts with, from the class's last ones. */
export interface FormStart {
  /** Null with no work yet, or when the last was scored in a way the form doesn't offer. */
  readonly scoring: NewScoring | null;
  readonly lastRubricId: RubricId | null;
  /** The class's Student Page is on, so students read the title, the description and the dates. */
  readonly studentsSee: boolean;
}

export interface Rubric {
  readonly id: RubricId;
  readonly name: string;
  readonly criteria: number;
  /** The competencies it scores, which the assessment then has. Null when it scores none. */
  readonly competencyIds: readonly CompetencyId[] | null;
}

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

type Fields = Readonly<Record<string, unknown>>;

const hasRubric = (classId: ClassId, { rubricId }: Fields): boolean =>
  Boolean(rubricId && getRubricById(classId, textOf(rubricId)));

/** The scoring of the assessment made last. */
function lastScoring(classId: ClassId, work: readonly Fields[]): NewScoring | null {
  const madeAt = (piece: Fields) => textOf(piece['created']);
  const live = work.filter(piece => !piece['deletedAt']);
  const last = live.reduce<Fields>((best, piece) => (madeAt(piece) >= madeAt(best) ? piece : best), {});
  const mode = live.length ? textOf(last['scoreMode']) || 'proficiency' : '';
  if (mode === 'points' || mode === 'complete') return mode;
  if (mode !== 'proficiency') return null;
  if (hasRubric(classId, last)) return 'rubric';
  return readChoosable(classId).length ? 'competencies' : null;
}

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
  };
});

/** 'not found': it names something no longer in the class. A category lost on the way would change what it counts for. */
export type Created = 'created' | 'not allowed' | 'not found';

function hasAll(classId: ClassId, { categoryId, moduleId, scoring, rubricId, competencyIds }: NewAssessment): boolean {
  const has = <Id>(rows: readonly { readonly id: Id }[], id: Id | null) => !id || rows.some(row => row.id === id);
  return (
    has(readCategories(classId), categoryId) &&
    has(readModules(classId), moduleId) &&
    (scoring !== 'rubric' || has(readRubrics(classId), rubricId)) &&
    competencyIds.every(id => has(readChoosable(classId), id))
  );
}

function scoredAs({ scoring, outOf }: NewAssessment) {
  if (scoring === 'points') return { scoreMode: 'points', maxPoints: outOf };
  return scoring === 'complete' ? { scoreMode: 'complete', maxPoints: COMPLETE_MAX_POINTS } : {};
}

/** Those made since the page opened, by the id they were made with: the server gives each another. */
const made = new Set<AssessmentId>();

/** Adds it to the class. It has a local id until the server has it. Asked again with the same id, it makes no other. */
export function createAssessment(classId: ClassId, work: NewAssessment): Created {
  if (made.has(work.id)) return 'created';
  if (!may(classId, 'edit')) return 'not allowed';
  if (!hasAll(classId, work)) return 'not found';
  const { categoryId, moduleId, rubricId, due, scoring } = work;
  const date = work.assigned || readToday(classId);
  const piece = {
    id: work.id,
    title: work.title.trim(),
    date,
    dateAssigned: date,
    type: 'summative',
    // In their folders' order, where today's form has the class's own. No screen can make the two differ.
    tagIds: readChoosable(classId)
      .filter(({ id }) => work.competencyIds.includes(id))
      .map(({ storedAs }) => storedAs),
    evidenceType: 'written',
    description: work.description.trim(),
    notes: '',
    created: new Date().toISOString(),
    ...(categoryId && { categoryId, category_id: categoryId }),
    ...(due && { dueDate: due }),
    ...(moduleId && { moduleId }),
    ...(scoring === 'rubric' && rubricId && { rubricId }),
    ...scoredAs(work),
  };
  saveAssessments(classId, [...listOf(getAssessments(classId)), piece]);
  made.add(work.id);
  return 'created';
}
