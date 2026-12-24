// One student's work in groups, by category, unit, type or rubric, with their grade on each and the class's. The groups
// are in the class's own order, and work in none is last. shared/calc.ts works out every grade.
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { Shown } from './grades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import './layer.ts';
import {
  assessmentGroupGrade,
  classAssessmentGroupGrade,
  courseGradeMode,
  getOverallProficiency,
  studentGradeSummary,
} from '../shared/calc.ts';
import {
  ASSESSMENT_TYPES,
  ASSESSMENT_TYPES_RETIRED,
  assessmentTypeLabel,
  assessmentTypeOf,
  isPointsScored,
} from '../shared/constants.ts';
import { getAssignedAssessments } from '../shared/data-assessments.ts';
import { categoryCalcMode, getAssessmentCategoryId, getCategories } from '../shared/data-categories.ts';
import { getRubricById } from '../shared/data-rubrics.ts';
import { getModules } from '../shared/data-student-records.ts';
import { levelOf } from './competencyLevels.ts';
import { everyone } from './students.ts';

export type PieceGrouping = 'category' | 'module' | 'type' | 'rubric';

export interface PieceGroup {
  /** '' for the work in none. */
  readonly id: string;
  readonly name: string;
  readonly pieces: readonly AssessmentId[];
  /** Its share of the grade, in percent: a category's. 0 for the rest. */
  readonly weight: number;
  /** Null with nothing graded. */
  readonly grade: Shown | null;
  /** How full a bar of it is, in percent. */
  readonly fill: number;
}

interface Group {
  readonly id: string;
  readonly name: string;
  readonly category?: Fields;
}

const nameOr = (row: Fields, none: string): string => textOf(row['name']) || none;

const typesIn = (pieces: readonly Fields[]): readonly string[] => {
  const order: readonly string[] = [...ASSESSMENT_TYPES, ...ASSESSMENT_TYPES_RETIRED];
  const place = (type: string) => (order.includes(type) ? order.indexOf(type) : order.length);
  return [...new Set(pieces.map(piece => textOf(assessmentTypeOf(piece))).filter(Boolean))].sort(
    (a, b) => place(a) - place(b) || a.localeCompare(b),
  );
};

const rubricOf = (piece: Fields): string =>
  isPointsScored(piece) ? '' : textOf(piece['rubricId'] || piece['rubric_id']);

/** The groups there can be, and the one a piece is in. */
function groupsBy(classId: ClassId, by: PieceGrouping, pieces: readonly Fields[]) {
  const rows = (list: unknown, none: string): readonly Group[] =>
    listOf(list)
      .map(fieldsOf)
      .map(row => ({ id: textOf(row['id']), name: nameOr(row, none), ...(by === 'category' && { category: row }) }));
  switch (by) {
    case 'category':
      return {
        groups: rows(getCategories(classId), ''),
        none: 'No Category',
        of: (piece: Fields) => textOf(getAssessmentCategoryId(piece)),
      };
    case 'module':
      return { groups: rows(getModules(classId), 'Untitled Module'), none: 'No Module', of: moduleOf };
    case 'type':
      return {
        groups: typesIn(pieces).map(id => ({ id, name: textOf(assessmentTypeLabel(id)) })),
        none: 'No Type',
        of: (piece: Fields) => textOf(assessmentTypeOf(piece)),
      };
    case 'rubric':
      return {
        groups: [...new Set(pieces.map(rubricOf).filter(Boolean))].map(id => ({
          id,
          name: nameOr(fieldsOf(getRubricById(classId, id)), 'Rubric'),
        })),
        none: 'No Rubric',
        of: rubricOf,
      };
  }
}

const moduleOf = (piece: Fields): string => textOf(piece['moduleId']);

/** A category's own Calculation: Total Points, or Average of Percentages. The rest count points. */
const modeOf = ({ category }: Group) => (category ? categoryCalcMode(category) : 'points');

function gradeOf(value: unknown): Pick<PieceGroup, 'grade' | 'fill'> {
  if (!value) return { grade: null, fill: 0 };
  const { text, level, pct, prof } = fieldsOf(value);
  const full = numberOf(pct) ?? ((numberOf(prof) ?? 0) / 4) * 100;
  return {
    grade: { text: textOf(text), level: numberOf(level) ?? 0 },
    fill: Math.max(0, Math.min(100, full)),
  };
}

/** Each group with something in it, and its pieces as the data layer keeps them. */
function filled(classId: ClassId, by: PieceGrouping) {
  const pieces = listOf(getAssignedAssessments(classId)).map(fieldsOf);
  const { groups, none, of } = groupsBy(classId, by, pieces);
  const ids = new Set(groups.map(({ id }) => id));
  const all: readonly Group[] = [...groups, { id: '', name: none }];
  return all
    .map(group => ({
      group,
      // A piece whose unit or category is gone is in none.
      pieces: pieces.filter(piece => (ids.has(of(piece)) ? of(piece) : '') === group.id),
    }))
    .filter(({ pieces: those }) => those.length > 0);
}

export const readPieceGroups = kept(
  (classId: ClassId, studentId: StudentId, by: PieceGrouping): readonly PieceGroup[] =>
    filled(classId, by).map(({ group, pieces }) => ({
      id: group.id,
      name: group.name,
      pieces: pieces.map(({ id }) => toAssessmentId(id)),
      weight: numberOf(group.category?.['weight']) ?? 0,
      ...gradeOf(assessmentGroupGrade(classId, studentId, pieces, modeOf(group))),
    })),
);

/** The class's average on each group, by the group's id: "78%", "3.1", or both. '' when nobody has a grade in it. */
export const readGroupAverages = kept((classId: ClassId, by: PieceGrouping): Readonly<Record<string, string>> => {
  const students = everyone(classId).map(({ id }) => id);
  return Object.fromEntries(
    filled(classId, by).map(({ group, pieces }) => [
      group.id,
      textOf(fieldsOf(classAssessmentGroupGrade(classId, students, pieces, modeOf(group)))['text']),
    ]),
  );
});

/** The grade in the class, as the header has it: the level and its word in a Proficiency class, and in the others the
 * letter and percent, with the level first where the class shows both. Null with none. */
export const readCourseGrade = kept((classId: ClassId, studentId: StudentId): Shown | null => {
  if (courseGradeMode(classId) === 'proficiency') {
    const { value, text, word, level } = levelOf(classId, getOverallProficiency(classId, studentId));
    return value > 0 ? { text: `${text} ${word}`.trim(), level } : null;
  }
  const { text, level } = fieldsOf(studentGradeSummary(classId, studentId));
  return text ? { text: textOf(text), level: numberOf(level) ?? 0 } : null;
});
