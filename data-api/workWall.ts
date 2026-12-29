// The Work Wall: every student's work on one assessment, side by side, with how each stands and the level they have. It can
// be looked at by one criterion of the rubric, or by one competency. The teacher's own view: a grade not returned is in it.
// shared/calc.ts gives every level, and shared/grader.ts says who is waiting, as on every other screen.
import { readGivenTo } from './blocks.ts';
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, handBack, listOf, numberOf, textOf } from './check.ts';
import { readGradeUnits } from './groups.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import {
  assessmentCellValue,
  formatLevel,
  nearestScoreLevel,
  pieceTotal,
  rubricCriterionLevel,
  tagMarksByAssessment,
} from '../shared/calc.ts';
import { isCompletionScored, isPointsScored, isUnlinkedTag, scoreLevelText, scoreTagIds } from '../shared/constants.ts';
import { getSectionForTag } from '../shared/data-learning-map.ts';
import { getRubricById } from '../shared/data-rubrics.ts';
import { GradeState } from '../shared/grade-state.ts';
import { GraderWork } from '../shared/grader.ts';
import { pieceOf } from './piece.ts';
import type { HandedInWork } from './studentHandIns.ts';
import { markOf, readHandedIn } from './studentHandIns.ts';
import { everyone } from './students.ts';

/** Whether there is a wall: the work takes something from students, or something is in. */
export const hasWorkWall = kept((classId: ClassId, id: AssessmentId): boolean =>
  Boolean(GraderWork.workShown(classId, handBack(pieceOf(classId, id)))),
);

/** A criterion or a competency to look at the work by. */
export interface WallView {
  readonly id: string;
  readonly name: string;
}

export interface WallViews {
  readonly kind: 'criterion' | 'competency';
  readonly views: readonly WallView[];
}

const isRubricScored = (piece: Fields): boolean => Boolean(piece['rubricId']) && !isPointsScored(piece);

const criteriaOf = (classId: ClassId, piece: Fields): readonly Fields[] =>
  listOf(fieldsOf(getRubricById(classId, textOf(piece['rubricId'])))['criteria']).map(fieldsOf);

/** None for work scored as one whole. */
export const readWallViews = kept((classId: ClassId, id: AssessmentId): WallViews => {
  const piece = pieceOf(classId, id) ?? {};
  if (isRubricScored(piece)) {
    const views = criteriaOf(classId, piece).map(({ id: view, name, label }) => ({
      id: textOf(view),
      name: textOf(name) || textOf(label) || 'Criterion',
    }));
    return { kind: 'criterion', views };
  }
  const isWhole = isPointsScored(piece) || isCompletionScored(piece);
  const lines = isWhole ? [] : listOf(scoreTagIds(piece, classId)).map(textOf);
  const views = lines
    .filter(line => !isUnlinkedTag(line))
    .map(line => {
      const section = fieldsOf(getSectionForTag(classId, line));
      const tag = listOf(section['tags'])
        .map(fieldsOf)
        .find(({ id: own }) => own === line);
      return { id: line, name: textOf(tag?.['label']) || textOf(section['name']) || line };
    });
  return { kind: 'competency', views: views.length > 1 ? views : [] };
});

/** What a card says of the work. */
interface WallMark {
  /** "3+", "65/80", "M". '' for nothing given. */
  readonly mark: string;
  /** Its band, 1 to 4. 0 for none. */
  readonly level: number;
  /** To put them in order: the level, 0 to 4. */
  readonly worth: number;
}

export interface WallRow extends WallMark {
  readonly studentId: StudentId;
  /** Null for work graded, or that takes nothing. */
  readonly state: 'toGrade' | 'notIn' | null;
  readonly isDraft: boolean;
  /** Null with nothing in. */
  readonly handedIn: HandedInWork | null;
  /** Students graded together are one piece of work to grade, and share this. '' for one on their own. */
  readonly together: string;
}

function wholeMark(classId: ClassId, studentId: StudentId, piece: Fields): WallMark {
  const cell = fieldsOf(assessmentCellValue(classId, studentId, handBack(piece)));
  const value = numberOf(cell['value']) ?? 0;
  const outOf = numberOf(cell['outOf']) || numberOf(pieceTotal(piece)) || 100;
  const worth = cell['kind'] === 'points' ? (value / outOf) * 4 : value;
  const hasWorth = cell['kind'] === 'points' || cell['kind'] === 'level';
  return { ...markOf(classId, studentId, piece), worth: hasWorth ? worth : 0 };
}

/** On one criterion or competency alone. A mark that isn't a level, such as Missing, still shows. */
function markBy(classId: ClassId, studentId: StudentId, piece: Fields, by: string): WallMark {
  const cell = fieldsOf(assessmentCellValue(classId, studentId, handBack(piece)));
  if (cell['kind'] === 'status') return { mark: textOf(cell['text']), level: 0, worth: 0 };
  const criterion = isRubricScored(piece) && criteriaOf(classId, piece).find(({ id }) => textOf(id) === by);
  const own = criterion
    ? rubricCriterionLevel(classId, studentId, handBack(piece), criterion)
    : fieldsOf(
        listOf(tagMarksByAssessment(classId, studentId, by))
          .map(fieldsOf)
          .find(({ assessmentId }) => assessmentId === piece['id']),
      )['score'];
  const worth = numberOf(own) ?? 0;
  if (worth <= 0) return { mark: '', level: 0, worth: 0 };
  const level = numberOf(fieldsOf(nearestScoreLevel(worth))['level']) ?? 0;
  return { mark: textOf(formatLevel(classId, worth, '')), level, worth };
}

function rowsOf(classId: ClassId, id: AssessmentId, by: string, students: readonly StudentId[]): readonly WallRow[] {
  const piece = pieceOf(classId, id);
  if (!piece || !hasWorkWall(classId, id)) return [];
  const units = readGradeUnits(classId, id) ?? [];
  return students.map(studentId => {
    const found = textOf(GraderWork.workStateOf(classId, id, studentId));
    const isToGrade = found === 'tograde';
    const unit = units.find(({ members }) => members.length > 1 && members.includes(studentId));
    return {
      studentId,
      state: isToGrade ? 'toGrade' : found === 'notin' ? 'notIn' : null,
      isDraft: !isToGrade && GradeState.stateOf(classId, studentId, id) === GradeState.DRAFT,
      handedIn: readHandedIn(classId, studentId, id),
      together: unit?.studentId ?? '',
      ...(isToGrade
        ? { mark: '', level: 0, worth: 0 }
        : by
          ? markBy(classId, studentId, piece, by)
          : wholeMark(classId, studentId, piece)),
    };
  });
}

/** Everyone the work was given to, in order of last name. `by`: a view's id, '' for the whole of it. */
export const readWallRows = kept((classId: ClassId, id: AssessmentId, by: string): readonly WallRow[] =>
  rowsOf(classId, id, by, readGivenTo(classId, id)),
);

/** The same for the whole class, whoever the work was given to: the phone app's lists hide nobody. */
export const readWholeWallRows = kept((classId: ClassId, id: AssessmentId, by: string): readonly WallRow[] =>
  rowsOf(
    classId,
    id,
    by,
    everyone(classId).map(student => student.id),
  ),
);

/** The four levels' names, the highest first. */
export const WALL_LEVELS: readonly { readonly level: number; readonly name: string }[] = [4, 3, 2, 1].map(level => ({
  level,
  name: textOf(scoreLevelText(level, 0)),
}));
