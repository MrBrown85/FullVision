import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, CategoryId, ClassId, CompetencyId, ModuleId, RowId } from './ids.ts';
import { toAssessmentId, toCategoryId, toCompetencyId, toModuleId, toRowId } from './ids.ts';
import {
  getAssignedAssessments,
  getCategories,
  getRubricById,
  getSectionForTag,
  isCompletionScored,
  isDibelsScored,
  isPointsScored,
  pieceTotal,
  scoreKeyInfo,
  scoreTagIds,
} from './layer.ts';

/** levels: 1 to 4 on each row. points: out of a total. complete: Complete or Incomplete. dibels: a reading benchmark. */
export type Scoring = 'levels' | 'points' | 'complete' | 'dibels';

/** One thing a level is given on: a competency, or a row of the assessment's rubric. */
interface Row {
  readonly id: RowId;
  readonly name: string;
}

export interface Assessment {
  readonly id: AssessmentId;
  readonly title: string;
  readonly scoring: Scoring;
  /** The total it is marked out of, for points. */
  readonly outOf: number | null;
  /** For levels. Points and Complete work have one mark for the whole piece. */
  readonly rows: readonly Row[];
  readonly categoryId: CategoryId | null;
  readonly moduleId: ModuleId | null;
  /** The competencies it is linked to. */
  readonly competencyIds: readonly CompetencyId[];
  /** Days as YYYY-MM-DD, '' when not set. */
  readonly assigned: string;
  readonly due: string;
}

export interface Category {
  readonly id: CategoryId;
  readonly name: string;
  /** Its share of the grade, as a percent. */
  readonly weight: number;
}

function scoringOf(piece: Readonly<Record<string, unknown>>): Scoring {
  if (isDibelsScored(piece)) return 'dibels';
  if (isCompletionScored(piece)) return 'complete';
  return isPointsScored(piece) ? 'points' : 'levels';
}

function rowsOf(classId: ClassId, piece: Readonly<Record<string, unknown>>): readonly Row[] {
  const rubric = piece['rubricId'] ? fieldsOf(getRubricById(classId, textOf(piece['rubricId']))) : {};
  const criteria = listOf(rubric['criteria']);
  const ids: readonly unknown[] = criteria.length ? criteria.map(c => fieldsOf(c)['id']) : scoreTagIds(piece, classId);
  return ids.map(id => {
    const row = toRowId(id);
    return { id: row, name: textOf(fieldsOf(scoreKeyInfo(classId, piece, row))['label']) };
  });
}

function competenciesOf(classId: ClassId, tagIds: unknown): readonly CompetencyId[] {
  const ids = listOf(tagIds).map(id => fieldsOf(getSectionForTag(classId, textOf(id)))['id']);
  return [...new Set(ids.filter(Boolean).map(toCompetencyId))];
}

function toAssessment(classId: ClassId, value: unknown): Assessment {
  const piece = fieldsOf(value);
  const scoring = scoringOf(piece);
  return {
    id: toAssessmentId(piece['id']),
    title: textOf(piece['title']),
    scoring,
    outOf: scoring === 'points' ? numberOf(pieceTotal(piece)) : null,
    rows: scoring === 'levels' ? rowsOf(classId, piece) : [],
    categoryId: piece['categoryId'] ? toCategoryId(piece['categoryId']) : null,
    moduleId: piece['moduleId'] ? toModuleId(piece['moduleId']) : null,
    competencyIds: competenciesOf(classId, piece['tagIds']),
    assigned: textOf(piece['date']),
    due: textOf(piece['dueDate']),
  };
}

/** The class's work, in its own order. A draft is left out: it takes no marks until it is assigned. */
export const readAssessments = kept((classId: ClassId): readonly Assessment[] =>
  listOf(getAssignedAssessments(classId)).map(piece => toAssessment(classId, piece)),
);

export const readAssessment = kept(
  (classId: ClassId, assessmentId: AssessmentId): Assessment | null =>
    readAssessments(classId).find(piece => piece.id === assessmentId) ?? null,
);

/** As the teacher put them, then by name. */
function inTheirOrder(categories: readonly Readonly<Record<string, unknown>>[]) {
  const placeOf = (category: Readonly<Record<string, unknown>>) => numberOf(category['displayOrder']) ?? 0;
  return [...categories].sort((a, b) => placeOf(a) - placeOf(b) || textOf(a['name']).localeCompare(textOf(b['name'])));
}

export const readCategories = kept((classId: ClassId): readonly Category[] =>
  inTheirOrder(listOf(getCategories(classId)).map(fieldsOf)).map(category => {
    return {
      id: toCategoryId(category['id']),
      name: textOf(category['name']),
      weight: numberOf(category['weight']) ?? 0,
    };
  }),
);
