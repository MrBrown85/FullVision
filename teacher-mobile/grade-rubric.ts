// @ts-check
/* grade-rubric.ts — what a grading card's rows show: an assessment's own rubric, and the level and ± on a
   criterion or a competency. */
import type { Assessment } from '../data-api/assessments.ts';
import { type CompetencyRow, readCompetencyMarks, readCompetencyRows } from '../data-api/byCompetency.ts';
import { type RowId, toClassId, toRowId } from '../data-api/ids.ts';
import {
  type Marking,
  type MarkingLevel,
  type MarkingRow,
  readMarked,
  readMarking,
  readRubricId,
} from '../data-api/marking.ts';
import { type Cell, readMark } from '../data-api/marks.ts';
import { Grading, pieceAt } from './grade-shared.ts';

/* A competency row's level and ±: its own, or on rubric work the level of the criteria that feed it (one level, or the
   lowest marked mixed, with no ±). */
export function _tagState(cell: Cell, rowId: string): PhoneLevelState {
  const now = readCompetencyMarks(cell.classId, cell.studentId, cell.assessmentId)[toRowId(rowId)];
  return { level: now ? now.level : 0, mod: now ? now.plusMinus : 0, mixed: !!now && now.isMixed };
}

/* The competencies a piece is scored on, in place of its rubric's criteria: those the criteria feed, then each criterion
   that feeds none (Grade by Competencies). */
export const _tagRows = (cid: string, piece: Assessment): readonly CompetencyRow[] =>
  readCompetencyRows(toClassId(cid), piece.id);

/* ── Rubric view (Rubric Bank plan §5, PR 10) ──────────────────
       An assessment with a rubric of its own is scored by criterion, as the
       desktop's Rubric view does: one row per criterion. Tags | Rubric
       switches to one row per competency. An Advanced Rubric's criterion
       also has a Checks button that opens its checkboxes under the row;
       ticking gives the level they suggest unless the teacher picked one by
       hand. */

/** A rubric of the work's own, and its criteria: none for one that has no rows. */
export interface OwnRubric {
  marking: Marking;
  rows: readonly MarkingRow[];
}

export function _ownRubric(cid: string, piece: Assessment | null): OwnRubric | null {
  if (!piece || !piece.onRubric || !readRubricId(toClassId(cid), piece.id)) return null;
  const marking = readMarking(toClassId(cid), piece.id);
  return marking && { marking: marking, rows: marking.kind === 'competencies' ? [] : marking.rows };
}
export function _rubricViewOn(cid: string, piece: Assessment | null) {
  return !!piece && !!_ownRubric(cid, piece) && Grading._rubricView[piece.id] !== false;
}

/** One criterion of the work's rubric. */
export interface FoundCriterion {
  marking: Marking;
  row: MarkingRow;
}
export function _findCriterion(cid: string, aid: string, critId: string): FoundCriterion | null {
  const own = _ownRubric(cid, pieceAt(cid, aid));
  const row = own && own.rows.find(({ id }) => id === critId);
  return own && row ? { marking: own.marking, row: row } : null;
}
// The criterion's level by its key: 1 to 4, or a number of a Six-Point rubric's own. 0 for none.
export const _keyNow = (cell: Cell, rowId: RowId): number =>
  readMarked(cell.classId, cell.studentId, cell.assessmentId).keys[rowId] || 0;
export const _levelAt = (marking: Marking, key: number): MarkingLevel | undefined =>
  marking.levels.find(level => level.key === key);
// "5 Proficient" on a rubric with levels of its own: the number and the name.
export const _ownLabel = (level: MarkingLevel | undefined): string => (level ? level.key + ' ' + level.name : '');

// A criterion's level and ±. It has one of its own, so it is never mixed.
export function _critState(cell: Cell, rowId: RowId): PhoneLevelState {
  const now = readMark(cell).levels[rowId];
  return { level: now ? now.level : 0, mod: now ? now.plusMinus : 0, mixed: false };
}

// Whether the student has a grade on the piece: a level, points, or Complete or Incomplete.
export function _isGraded(cell: Cell): boolean {
  const mark = readMark(cell);
  if (mark.points !== null || mark.complete !== null || Object.keys(mark.levels).length) return true;
  const piece = pieceAt(cell.classId, cell.assessmentId);
  // Rubric work can hold a level on a competency its rubric leaves out.
  return (
    !!piece &&
    piece.onRubric &&
    Object.values(readCompetencyMarks(cell.classId, cell.studentId, cell.assessmentId)).some(({ level }) => level > 0)
  );
}
