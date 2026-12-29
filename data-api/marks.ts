// One student's mark on one assessment: reading it and saving it. Every save goes through the app's one grader
// (shared/grader.ts), then to the outbox, which sends it, holds it with no internet and tries again. So a save here is
// done when the function returns; saving.ts says when the server has it.
import { may } from './access.ts';
import { readAssessment, readAssessments } from './assessments.ts';
import type { Scoring } from './assessments.ts';
import { kept } from './changes.ts';
import { fieldsOf, handBack, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import './layer.ts';
import { pointsPossibleFor } from '../shared/calc.ts';
import { isScoreEntered, normalizeScoreMod } from '../shared/constants.ts';
import { getScoreComment } from '../shared/data-report-notes.ts';
import { getRubricById } from '../shared/data-rubrics.ts';
import { getAssignmentStatus, getCompletionMark, getPointsScore, isScoreLocked } from '../shared/data-scoring.ts';
import { getScores } from '../shared/data-shape-upgrades.ts';
import { getSaveProblem } from '../shared/data-sync-status.ts';
import { Grader } from '../shared/grader.ts';
import { refusedPointsText } from '../shared/points-typed.ts';
import { RubricScale } from '../shared/rubric-scale.ts';
import { pieceOf } from './piece.ts';
import { readStudents } from './students.ts';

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

/** What to say when a mark wasn't saved. A device with no room left shows on the sync dot alone. */
export function refusedWords(answer: Saved): string {
  if (answer.saved || answer.why === 'no room') return '';
  if (answer.why === 'not allowed') return 'Not saved. You can look at this class, but not change it.';
  if (answer.why === 'locked') return 'Not saved. Take off Missing or Excused to change this score.';
  return 'Not saved.';
}

const STATUS_CODES = { missing: 'NS', excused: 'EXC', late: 'LATE' } as const;
const STATUSES = ['missing', 'excused', 'late'] as const;

export const statusFrom = (code: unknown): Status | null =>
  STATUSES.find(status => STATUS_CODES[status] === code) ?? null;

const LEVELS: readonly LevelNumber[] = [1, 2, 3, 4];

/** Only a rubric with levels of its own has one above Extending, kept as 4 with a +. */
function toLevel(entry: Readonly<Record<string, unknown>>, hasOwnLevels: boolean): Level | null {
  const level = LEVELS.find(l => l === numberOf(entry['score']));
  if (!level) return null;
  const mod = normalizeScoreMod(level, entry['mod'], hasOwnLevels);
  return { level, plusMinus: mod > 0 ? 1 : mod < 0 ? -1 : 0 };
}

/** The level stored on a row, whether or not it is one of the work's own rows. */
export function levelOn({ classId, studentId, assessmentId }: Cell, rowId: RowId): Level | null {
  const entry = listOf(fieldsOf(getScores(classId))[studentId])
    .map(fieldsOf)
    .find(each => each['assessmentId'] === assessmentId && each['tagId'] === rowId);
  const rubricId = pieceOf(classId, assessmentId)?.['rubricId'];
  const hasOwnLevels = Boolean(rubricId) && RubricScale.has(getRubricById(classId, textOf(rubricId)));
  return entry ? toLevel(entry, hasOwnLevels) : null;
}

function levelsOf(cell: Cell): Mark['levels'] {
  const { classId, assessmentId } = cell;
  const levels: Record<RowId, Level> = {};
  for (const row of readAssessment(classId, assessmentId)?.rows ?? []) {
    const level = levelOn(cell, row.id);
    if (level) levels[row.id] = level;
  }
  return levels;
}

const readCell = kept((classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Mark => {
  const scoring = readAssessment(classId, assessmentId)?.scoring;
  const code: unknown = getAssignmentStatus(classId, studentId, assessmentId);
  const complete = scoring === 'complete' ? getCompletionMark(classId, studentId, assessmentId) : null;
  return {
    levels: levelsOf({ classId, studentId, assessmentId }),
    points: scoring === 'points' ? numberOf(getPointsScore(classId, studentId, assessmentId)) : null,
    complete: complete === null ? null : complete === 'complete',
    status: statusFrom(code),
    locked: isScoreLocked(classId, studentId, assessmentId),
    comment: getScoreComment(classId, studentId, assessmentId),
  };
});

export const readMark = (cell: Cell): Mark => readCell(cell.classId, cell.studentId, cell.assessmentId);

/** Who has a level or a score on each piece, as the phone app's list counts them: one under Missing or Excused is there, and
 * so is one kept on a row the piece no longer has. */
export const readGraded = kept((classId: ClassId): Readonly<Record<AssessmentId, readonly StudentId[]>> => {
  const scores = fieldsOf(getScores(classId));
  const pieces = readAssessments(classId).map(({ id }) => ({ id, piece: pieceOf(classId, id) }));
  const students = readStudents(classId, 'lastName').map(({ id }) => ({
    id,
    entries: listOf(scores[id]).map(fieldsOf),
  }));
  return Object.fromEntries(
    pieces.map(({ id, piece }) => [
      id,
      students
        .filter(({ entries }) => entries.some(each => each['assessmentId'] === id && isScoreEntered(piece, each)))
        .map(student => student.id),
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

/** Saves unless there is a reason not to. The grader answers false when the work is locked, or the device is full. */
export function save(cell: Cell, why: Refusal | null, write: () => unknown): Saved {
  if (why) return { saved: false, why };
  if (write() !== false) return { saved: true };
  const locked = isScoreLocked(cell.classId, cell.studentId, cell.assessmentId);
  return { saved: false, why: locked ? 'locked' : 'no room' };
}

/** From Emerging to Extending, with +, − or neither. Swift's values are checked here too. */
const isLevel = ({ level, plusMinus }: Level): boolean => LEVELS.includes(level) && [-1, 0, 1].includes(plusMinus);

/** Why these points can't be saved, in words for the teacher. '' when they can: 0 or more, and no more than extra credit
    allows on this student's total. */
export function pointsProblem(cell: Cell, points: number): string {
  const { classId, studentId, assessmentId } = cell;
  const total = numberOf(pointsPossibleFor(classId, studentId, handBack(pieceOf(classId, assessmentId) ?? {}))) ?? 0;
  return refusedPointsText(points, total, numberOf(getPointsScore(classId, studentId, assessmentId)), '');
}

const isScore = (cell: Cell, points: number): boolean => Number.isFinite(points) && !pointsProblem(cell, points);

/** A level on one competency or rubric row. Null clears it. */
export function setLevel(cell: Cell, rowId: RowId, level: Level | null): Saved {
  const { classId, studentId, assessmentId } = cell;
  const known = readAssessment(classId, assessmentId)?.rows.some(row => row.id === rowId);
  const possible = level === null || isLevel(level) ? null : 'not a possible mark';
  const why = refusal(cell, 'levels') ?? (known ? possible : 'not found');
  return save(cell, why, () =>
    Grader.setLevel(classId, studentId, assessmentId, rowId, level?.level ?? 0, level?.plusMinus ?? 0),
  );
}

/** Points for the whole piece. 0 is a mark; null clears it. */
export function setPoints(cell: Cell, points: number | null): Saved {
  const possible = () => (points === null || isScore(cell, points) ? null : 'not a possible mark');
  const why = refusal(cell, 'points') ?? possible();
  return save(cell, why, () => Grader.setPoints(cell.classId, cell.studentId, cell.assessmentId, points));
}

export function setComplete(cell: Cell, complete: boolean | null): Saved {
  const mark = complete === null ? null : complete ? 'complete' : 'incomplete';
  return save(cell, refusal(cell, 'complete'), () =>
    Grader.setMark(cell.classId, cell.studentId, cell.assessmentId, mark),
  );
}

/** Missing, Excused or Late. Null takes it off. The grader's answer says whether Missing also wrote zeros, not whether it
    saved, so the device is asked. */
export function setStatus(cell: Cell, status: Status | null): Saved {
  const why = refusal(cell);
  if (why) return { saved: false, why };
  Grader.setStatus(cell.classId, cell.studentId, cell.assessmentId, status && STATUS_CODES[status]);
  return getSaveProblem() ? { saved: false, why: 'no room' } : { saved: true };
}

export function setComment(cell: Cell, comment: string): Saved {
  return save(cell, refusal(cell), () =>
    Grader.setOverallComment(cell.classId, cell.studentId, cell.assessmentId, comment),
  );
}
