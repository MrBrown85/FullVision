// One student's work in groups, by category, unit, type or rubric, with their grade on each and the class's. The groups
// are in the class's own order, and work in none is last.
import type { Category, Piece } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import type { GroupGrade } from '../layer/grades/overall.ts';
import { classGradeOn, gradeOn, groupFill, groupShown, overallShown } from '../layer/grades/overall.ts';
import {
  ASSESSMENT_TYPES,
  ASSESSMENT_TYPES_RETIRED,
  assessmentTypeLabel,
  assessmentTypeOf,
} from '../shared/constants.ts';
import { kept } from './changes.ts';
import { basisOf, classGrades } from './classGrades.ts';
import { levelIn } from './competencyLevels.ts';
import type { Shown } from './grades.ts';
import type { ClassId, StudentId, AssessmentId } from './ids.ts';
import { idsIn } from './overall.ts';
import { layer } from './parts.ts';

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

type Work = ReturnType<ReturnType<typeof layer>['work']['list']>[number];

interface Group {
  /** '' for the work in none. */
  readonly id: string;
  readonly name: string;
  /** A category's. The rest count points, and have no share of the grade. */
  readonly weight?: number;
  readonly counting?: Category['counting'];
}

interface Way {
  readonly groups: readonly Group[];
  /** What the work in none is under. */
  readonly none: string;
  /** The one a piece is in. */
  readonly of: (work: Work) => string | null;
}

const typeOf = ({ kind }: Work): string => assessmentTypeOf({ evidenceType: kind });

/** FullVision's own types in their order, then the teacher's. */
function typesIn(work: readonly Work[]): readonly string[] {
  const order: readonly string[] = [...ASSESSMENT_TYPES, ...ASSESSMENT_TYPES_RETIRED];
  const placeOf = (type: string): number => (order.includes(type) ? order.indexOf(type) : order.length);
  return [...new Set(work.map(typeOf).filter(Boolean))].sort(
    (one, other) => placeOf(one) - placeOf(other) || one.localeCompare(other),
  );
}

const rubricOf = ({ scoring, rubric }: Work): string | null => (scoring === 'levels' ? rubric : null);

function wayOf(classId: ClassId, by: PieceGrouping, work: readonly Work[]): Way {
  const { rubrics, things } = layer();
  switch (by) {
    case 'category':
      return { groups: things.list(classId, 'category'), none: 'No Category', of: ({ category }) => category };
    case 'module': {
      const units = things.list(classId, 'unit').map(({ id, name }) => ({ id, name: name || 'Untitled Unit' }));
      return { groups: units, none: 'No Unit', of: ({ unit }) => unit };
    }
    case 'type':
      return {
        groups: typesIn(work).map(id => ({ id, name: assessmentTypeLabel(id) })),
        none: 'No Type',
        of: typeOf,
      };
    case 'rubric': {
      const used = [...new Set(work.flatMap(each => rubricOf(each) ?? []))];
      const named = used.map(id => ({
        id,
        name: rubrics.list(classId).find(each => each.id === id)?.name || 'Rubric',
      }));
      return { groups: named, none: 'No Rubric', of: rubricOf };
    }
  }
}

/** Each group with something in it, and its pieces in the class's order. */
function filled(classId: ClassId, by: PieceGrouping, grades: Grades) {
  const work = layer()
    .work.list(classId)
    .filter(({ isDraft }) => !isDraft);
  const { groups, none, of } = wayOf(classId, by, work);
  const known = new Set(groups.map(({ id }) => id));
  // Work whose unit or category is gone is in none.
  const groupOf = (each: Work): string => {
    const id = of(each) ?? '';
    return known.has(id) ? id : '';
  };
  const last: Group = { id: '', name: none };
  return [...groups, last]
    .map(group => ({
      group,
      pieces: work
        .filter(each => groupOf(each) === group.id)
        .flatMap(({ id }): Piece | readonly Piece[] => grades.of.work.find(piece => piece.id === id) ?? []),
    }))
    .filter(({ pieces }) => pieces.length > 0);
}

/** The grade on a group, and how full a bar of it is, in percent. */
function shownOf(grades: Grades, grade: GroupGrade): Pick<PieceGroup, 'grade' | 'fill'> {
  const shown = groupShown(grades, grade);
  return shown.text ? { grade: shown, fill: groupFill(grades, grade) } : { grade: null, fill: 0 };
}

export const readPieceGroups = kept(
  (classId: ClassId, studentId: StudentId, by: PieceGrouping): readonly PieceGroup[] => {
    const grades = classGrades(classId);
    if (!grades) return [];
    return filled(classId, by, grades).map(({ group: { id, name, weight = 0, counting }, pieces }) => ({
      id,
      name,
      pieces: pieces.map(piece => piece.id),
      weight,
      ...shownOf(grades, gradeOn(grades, studentId, pieces, counting)),
    }));
  },
);

/** The class's average on each group, by the group's id: "78%", "3.1", or both. '' when nobody has a grade in it. */
export const readGroupAverages = kept((classId: ClassId, by: PieceGrouping): Readonly<Record<string, string>> => {
  const grades = classGrades(classId);
  if (!grades) return {};
  const averages = filled(classId, by, grades).map(({ group, pieces }) => {
    const average = classGradeOn(grades, idsIn(classId), pieces, group.counting);
    return [group.id, groupShown(grades, average).text] as const;
  });
  return Object.fromEntries(averages);
});

/** The grade in the class, as the header has it: the level and its word in a Proficiency class, and in the others the
    letter and percent, with the level first where the class shows both. Null with none. */
export const readCourseGrade = kept((classId: ClassId, studentId: StudentId): Shown | null => {
  const grades = classGrades(classId);
  if (!grades) return null;
  if (grades.of.style === 'proficiency') {
    const { value, text, word, level } = levelIn(grades.of, grades.overall(studentId));
    return value > 0 ? { text: `${text} ${word}`.trim(), level } : null;
  }
  const shown = overallShown(grades, studentId, basisOf(classId, studentId));
  return shown.text ? shown : null;
});
