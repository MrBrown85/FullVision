// The Work Wall: every student's work on one assessment, side by side, with how each stands and the level they have. It can
// be looked at by one criterion of the rubric, or by one competency. The teacher's own view: a grade not returned is in it.
import { levelOnRow, outOfFour } from '../layer/grades/cell.ts';
import { competencyLevel, isOut } from '../layer/grades/piece.ts';
import { levelRead } from '../layer/grades/scale.ts';
import { levelText } from '../layer/grades/words.ts';
import type { Assessment } from './assessments.ts';
import { readAssessment } from './assessments.ts';
import { readGivenTo } from './blocks.ts';
import { kept } from './changes.ts';
import { onPiece, WHOLE } from './classGrades.ts';
import { readCellShown } from './grades.ts';
import { readGradeUnits } from './groups.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { rubricOf } from './rubricOf.ts';
import { isDraft } from './standing.ts';
import type { HandedInWork } from './studentHandIns.ts';
import { cornerOf, readHandedIn, showsWork } from './studentHandIns.ts';
import { everyone } from './students.ts';
import { workStateOf } from './waiting.ts';

export { WALL_LEVELS } from './wallLevels.ts';

/** A criterion or a competency to look at the work by. */
export interface WallView {
  readonly id: string;
  readonly name: string;
}

export interface WallViews {
  readonly kind: 'criterion' | 'competency';
  readonly views: readonly WallView[];
}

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
  /** A Return would give it now. A draft of work sent back to be revised waits for that first. */
  readonly isToReturn: boolean;
  /** Null with nothing in. */
  readonly handedIn: HandedInWork | null;
  /** Students graded together are one piece of work to grade, and share this. '' for one on their own. */
  readonly together: string;
}

/** Whether there is a wall: the work takes something from students, or something is in. */
export const hasWorkWall = showsWork;

/** None for work scored as one whole. */
export const readWallViews = kept((classId: ClassId, id: AssessmentId): WallViews => {
  const rows = readAssessment(classId, id)?.rows ?? [];
  if (rubricOf(classId, id)) return { kind: 'criterion', views: rows };
  const views = rows.filter(row => row.id !== WHOLE);
  return { kind: 'competency', views: views.length > 1 ? views : [] };
});

const UNMARKED: WallMark = { mark: '', level: 0, worth: 0 };

/** On one criterion or competency alone. A mark that isn't a level, such as Missing, still shows. */
function markBy(classId: ClassId, studentId: StudentId, { id }: Assessment, by: string): WallMark {
  return onPiece(classId, id, UNMARKED, (grades, piece) => {
    const marked = grades.mark(studentId, piece);
    if (isOut(marked)) return { ...UNMARKED, mark: readCellShown(classId, studentId, id).text };
    const competency = piece.competencies.find(each => each === by);
    const worth = competency
      ? competencyLevel(piece, marked, competency, grades.of.scale)?.value
      : levelOnRow(grades, studentId, piece, by);
    return worth ? { mark: levelText(grades.of, worth), level: levelRead(worth), worth } : UNMARKED;
  });
}

const wholeMark = (classId: ClassId, studentId: StudentId, piece: Assessment): WallMark => ({
  ...cornerOf(classId, studentId, piece),
  worth: onPiece(classId, piece.id, 0, (grades, own) => outOfFour(grades, studentId, own)),
});

function rowsOf(classId: ClassId, id: AssessmentId, by: string, students: readonly StudentId[]): readonly WallRow[] {
  const piece = readAssessment(classId, id);
  if (!piece || !hasWorkWall(classId, id)) return [];
  const units = readGradeUnits(classId, id) ?? [];
  return students.map(studentId => {
    const found = workStateOf(classId, studentId, id);
    const isToGrade = found === 'toGrade';
    const unit = units.find(({ members }) => members.length > 1 && members.includes(studentId));
    const given = by ? markBy(classId, studentId, piece, by) : wholeMark(classId, studentId, piece);
    return {
      studentId,
      state: found === 'toGrade' || found === 'notIn' ? found : null,
      isToReturn: found === 'toReturn',
      isDraft: !isToGrade && isDraft({ classId, studentId, assessmentId: id }),
      handedIn: readHandedIn(classId, studentId, id),
      together: unit?.studentId ?? '',
      ...(isToGrade ? UNMARKED : given),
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
