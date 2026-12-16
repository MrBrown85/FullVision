// @ts-check
// teacher/held-score.js — a score kept under Missing or Excused, as the teacher's screens show it.
//
// Missing, Excused and Late can go on scored work (Colin, 2026-12-16: a teacher excuses a piece a
// student made up another way, and keeps the score there for themselves and the student to see).
// The score stays; the status decides how it counts (calc.js). The gradebook cell shows only the
// status (Colin: "teachers can see it if they click"); the grader says "Excused · 8 of 10".
import { assessmentCellValue, pieceTotal } from '../shared/calc.js';
import { PROF_LABELS } from '../shared/constants.js';
import { getAssignmentStatus } from '../shared/data-scoring.js';

/**
 * The cell as it would be with no Missing or Excused on it, or null when the work has no status
 * that hides a score, or no score under it.
 * @param {string} cid @param {string} sid @param {FvAssessment} a
 * @returns {CalcCell | null}
 */
export function heldCell(cid, sid, a) {
  const status = getAssignmentStatus(cid, sid, a.id);
  if (status !== 'NS' && status !== 'EXC') return null;
  const cell = assessmentCellValue(cid, sid, /** @type {CalcAssessment} */ (a), true);
  return cell.kind === 'none' || cell.kind === 'dibels' ? null : cell;
}

/**
 * The assessment's grade for the student, in words, and the colour its capsule takes: a level's
 * own colour, Complete green, Incomplete and Missing red, points dark, Excused and ungraded grey.
 * A score kept under Missing or Excused follows the status: "Excused · 8 of 10".
 * @param {string} cid @param {FvAssessment} a @param {string} sid
 * @returns {GraderGrade}
 */
export function graderGrade(cid, a, sid) {
  const cell = assessmentCellValue(cid, sid, /** @type {CalcAssessment} */ (a));
  if (cell.kind !== 'status') return _gradeOf(a, cell);
  const held = heldCell(cid, sid, a);
  const word = cell.status === 'NS' ? 'Missing' : 'Excused';
  return {
    text: held ? word + ' · ' + _gradeOf(a, held).text : word,
    tone: cell.status === 'NS' ? 'l1' : 'muted',
  };
}

/** @param {FvAssessment} a @param {CalcCell} cell @returns {GraderGrade} */
function _gradeOf(a, cell) {
  if (cell.kind === 'complete')
    return cell.mark === 'complete' ? { text: 'Complete', tone: 'l3' } : { text: 'Incomplete', tone: 'l1' };
  if (cell.kind === 'level') {
    const lv = /** @type {1 | 2 | 3 | 4} */ (Math.max(1, Math.min(4, cell.level)));
    return { text: PROF_LABELS[lv] + ' (' + cell.text + ')', tone: 'l' + lv };
  }
  if (cell.kind === 'points') return { text: cell.text + ' of ' + (cell.outOf || pieceTotal(a) || 100), tone: 'ink' };
  return { text: 'Not Graded', tone: 'muted' };
}
