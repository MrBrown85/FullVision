// One student's mark on one assessment: reading it and saving it. A save here is done when the function returns: it is on
// this device, and is sent, held with no internet and tried again. saving.ts says when the server has it.
import type { Marked } from '../layer/grades/marked.ts';
import type { Give, Whose } from '../layer/limits.ts';
import { isWithheld } from '../layer/limits.ts';
import { amount, text } from '../layer/reads.ts';
import { fieldIn } from '../layer/view.ts';
import { refusedPointsText } from '../shared/points-typed.ts';
import { RubricScale } from '../shared/rubric-scale.ts';
import { may } from './access.ts';
import type { Scoring } from './assessments.ts';
import { readAssessment, readAssessments } from './assessments.ts';
import { kept } from './changes.ts';
import { keyOf, onPiece } from './classGrades.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { give } from './pressed.ts';
import { rubricOf } from './rubricOf.ts';
import { markOn } from './separate.ts';
import { readStudents } from './students.ts';

export { refusedWords, statusFrom } from '../data-api/markWords.ts';

/** Which mark: whose, on what. */
export interface Cell {
  readonly classId: ClassId;
  readonly studentId: StudentId;
  readonly assessmentId: AssessmentId;
}

export type LevelNumber = 1 | 2 | 3 | 4;

/** Emerging 1 to Extending 4, with + (1) or − (-1). */
export interface Level {
  readonly level: LevelNumber;
  readonly plusMinus: -1 | 0 | 1;
}

export type Status = 'missing' | 'excused' | 'late';

export interface Mark {
  /** By row. A row with no level isn't in it. */
  readonly levels: Readonly<Record<RowId, Level>>;
  readonly points: number | null;
  readonly complete: boolean | null;
  readonly status: Status | null;
  /** Missing and Excused work takes no new mark until the status comes off. */
  readonly locked: boolean;
  readonly comment: string;
}

/** Why nothing was saved. no room: this device is full, so the mark may be lost when FullVision closes. */
type Refusal = 'not allowed' | 'not found' | 'locked' | 'wrong kind of mark' | 'not a possible mark' | 'no room';

export type Saved = { readonly saved: true } | { readonly saved: false; readonly why: Refusal };

const LEVELS: readonly LevelNumber[] = [1, 2, 3, 4];

/** Only a rubric with levels of its own has one above Extending, kept as 4 with a +. */
function levelIn({ classId, assessmentId }: Cell, marked: Marked | null, key: string): Level | null {
  const given = marked?.levels.get(key);
  const level = LEVELS.find(each => each === given?.level);
  if (!given || !level) return null;
  const sign = RubricScale.has(rubricOf(classId, assessmentId)) ? given.kept : given.sign;
  return { level, plusMinus: sign > 0 ? 1 : sign < 0 ? -1 : 0 };
}

const markedOn = ({ classId, studentId, assessmentId }: Cell): Marked | null =>
  onPiece(classId, assessmentId, null, (grades, piece) => grades.mark(studentId, piece));

/** The level stored on a row, whether or not it is one of the work's own rows. */
export const levelOn = (cell: Cell, rowId: RowId): Level | null => levelIn(cell, markedOn(cell), keyOf(rowId));

const readCell = kept((classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Mark => {
  const cell = { classId, studentId, assessmentId };
  const piece = readAssessment(classId, assessmentId);
  const [marked, mark] = [markedOn(cell), markOn(cell)];
  const levels: Record<RowId, Level> = {};
  for (const { id } of piece?.rows ?? []) {
    const level = levelIn(cell, marked, keyOf(id));
    if (level) levels[id] = level;
  }
  const score = marked?.score ?? null;
  return {
    levels,
    points: piece?.scoring === 'points' ? score : null,
    complete: piece?.scoring === 'complete' && score !== null ? score > 0 : null,
    status: marked?.status ?? null,
    locked: isWithheld(mark),
    comment: text(mark.parts['comment/']?.put),
  };
});

export const readMark = (cell: Cell): Mark => readCell(cell.classId, cell.studentId, cell.assessmentId);

/** Whether the student has a level or a score on the work, on a row it no longer has too. A Complete or Incomplete is none
    on work that is scored in points now. */
export function isGraded(cell: Cell): boolean {
  const isPoints = readAssessment(cell.classId, cell.assessmentId)?.scoring === 'points';
  return Object.values(markOn(cell).parts).some(
    ({ part, put }) =>
      put !== null &&
      (part === 'level' || (part === 'score' && (!isPoints || amount(fieldIn(put, 'points')) !== null))),
  );
}

/** Who has one on each piece, as the phone app's list counts them: one under Missing or Excused is there. */
export const readGraded = kept((classId: ClassId): Readonly<Record<AssessmentId, readonly StudentId[]>> => {
  const students = readStudents(classId, 'lastName').map(({ id }) => id);
  return Object.fromEntries(
    readAssessments(classId).map(({ id: assessmentId }) => [
      assessmentId,
      students.filter(studentId => isGraded({ classId, studentId, assessmentId })),
    ]),
  );
});

/** Why this cell can't take a save, or null. `scoring` is the kind of mark being given; a status fits any. */
export function refusal(cell: Cell, scoring?: Scoring): Refusal | null {
  if (!may(cell.classId, 'edit')) return 'not allowed';
  const piece = readAssessment(cell.classId, cell.assessmentId);
  const student = readStudents(cell.classId, 'lastName').some(s => s.id === cell.studentId);
  if (!piece || !student) return 'not found';
  return scoring && piece.scoring !== scoring ? 'wrong kind of mark' : null;
}

/** Saves unless there is a reason not to. False from `write`: the work is locked. */
export function save(cell: Cell, why: Refusal | null, write: () => unknown): Saved {
  if (why) return { saved: false, why };
  return write() === false ? { saved: false, why: 'locked' } : { saved: true };
}

/** Gives the student these, unless there is a reason not to. */
export const giveTo = (cell: Cell, why: Refusal | null, parts: readonly Part[]): Saved =>
  why
    ? { saved: false, why }
    : give(
        cell,
        parts.map(part => ({ student: cell.studentId, work: cell.assessmentId, ...part })),
      );

type Part = Give extends infer G ? (G extends Give ? Omit<G, 'student' | 'work'> : never) : never;

/** Where a row's marks are kept: under its rubric's row, its competency, or neither for the whole of the work. */
export function rowAt({ classId, assessmentId }: Cell, rowId: RowId): { criterion?: string; competency?: string } {
  const key = keyOf(rowId);
  if (!key) return {};
  const rubric = layer().work.read(classId, assessmentId)?.rubric;
  return rubric && layer().rubrics.read(classId, rubric)?.rows.length ? { criterion: key } : { competency: key };
}

/** Why these points can't be saved, in words for the teacher. '' when they can: 0 or more, and no more than extra credit
    allows on this student's total. */
export function pointsProblem(cell: Cell, points: number): string {
  const { classId, assessmentId } = cell;
  const marked = markedOn(cell);
  const total = marked?.ownOutOf ?? readAssessment(classId, assessmentId)?.outOf ?? 0;
  return refusedPointsText(points, total, marked?.score, '');
}

/** A level on one competency or rubric row. Null clears it. */
export function setLevel(cell: Cell, rowId: RowId, level: Level | null): Saved {
  const known = readAssessment(cell.classId, cell.assessmentId)?.rows.some(row => row.id === rowId);
  const why = refusal(cell, 'levels') ?? (known ? null : 'not found');
  const put = level && { level: level.level, sign: level.plusMinus };
  return giveTo(cell, why, [{ part: 'level', ...rowAt(cell, rowId), put }]);
}

/** Points for the whole piece. 0 is a mark; null clears it. A total of the student's own stays theirs. */
export function setPoints(cell: Cell, points: number | null): Saved {
  const isPossible = points === null || (Number.isFinite(points) && !pointsProblem(cell, points));
  const why = refusal(cell, 'points') ?? (isPossible ? null : 'not a possible mark');
  const put = points === null ? null : { points, outOf: markedOn(cell)?.ownOutOf ?? null };
  return giveTo(cell, why, [{ part: 'score', put }]);
}

export const setComplete = (cell: Cell, complete: boolean | null): Saved =>
  giveTo(cell, refusal(cell, 'complete'), [{ part: 'score', put: complete === null ? null : { complete } }]);

/** Missing, Excused or Late. Null takes it off. */
export const setStatus = (cell: Cell, status: Status | null): Saved =>
  giveTo(cell, refusal(cell), [{ part: 'status', put: status }]);

/** `whose`: typed in the group's box, or on this student's own line. */
export const setComment = (cell: Cell, comment: string, whose?: Whose): Saved =>
  giveTo(cell, refusal(cell), [{ part: 'comment', put: comment, ...(whose && { whose }) }]);
