// @ts-check
/* grade-card-rows.ts — a grading card's other rows: a competency, points, Complete or Incomplete, and
   Missing and Excused. */

import type { Assessment } from '../data-api/assessments.ts';
import type { CompetencyRow } from '../data-api/byCompetency.ts';
import { readScoreBox } from '../data-api/grading.ts';
import { levelOrder } from '../data-api/levelOrder.ts';
import { type Cell, readMark } from '../data-api/marks.ts';
import { pointsPctHtml } from '../shared/constants.ts';
import { _fineTuneHtml } from './grade-card-criteria.ts';
import { _tagState } from './grade-rubric.ts';

const MC = window.MComponents;

/* Missing and Excused, as one track on a card with nothing handed in
       (the board "Add Work for a Student"); Late waits for ⋯, where a status
       is set on work that is in. */
// html-safe: fixed labels; ids are ours
export function _statusTrackHtml(cell: Cell) {
  const status = _statusCode(cell);
  return (
    '<div class="m-status-row" role="group" aria-label="Status">' +
    [
      ['NS', 'Missing'],
      ['EXC', 'Excused'],
    ]
      .map(function (pair) {
        return (
          '<button type="button" class="m-status-pill' +
          (status === pair[0] ? ' m-status-active' : '') +
          '" data-action="m-grade-status" data-val="' +
          pair[0] +
          '" data-sid="' +
          cell.studentId +
          '" data-aid="' +
          cell.assessmentId +
          '" aria-pressed="' +
          (status === pair[0]) +
          '">' +
          pair[1] +
          '</button>'
        );
      })
      .join('') +
    '</div>'
  );
}
/** A status by the code the phone's buttons and chips carry. '' for none. */
export function _statusCode(cell: Cell): '' | 'NS' | 'EXC' | 'LATE' {
  const status = readMark(cell).status;
  return status ? ({ missing: 'NS', excused: 'EXC', late: 'LATE' } as const)[status] : '';
}
// html-safe: the name goes through MC.esc; the colour is the door's
export const _tagNameHtml = (row: CompetencyRow) =>
  '<span class="m-score-tag-dot" style="background:' + (row.colour || '#888') + '"></span>' + MC.esc(row.name);
/* A competency's row (work scored by competency, not by rubric
       criterion): its name over a track, with − and + beside the name once a
       level is chosen, and `more` (a ⋯ on a group's split card) after them. */
// html-safe: labels go through MC.esc; colours are the door's; ids and levels are ours or numbers
export function _tagGroupHtml(cell: Cell, row: CompetencyRow, more?: string) {
  const rowIds = ' data-sid="' + cell.studentId + '" data-aid="' + cell.assessmentId + '" data-tid="' + row.id + '"';
  const now = _tagState(cell, row.id);
  return (
    '<div class="m-score-group" data-level="' +
    (now.mixed ? 0 : now.level) +
    '"><div class="m-crit-head"><span class="m-crit-name">' +
    _tagNameHtml(row) +
    '</span><div class="m-crit-tools">' +
    _fineTuneHtml(rowIds, now.mixed ? 0 : now.level, now.mod, row.name) +
    (more || '') +
    '</div></div>' +
    '<div class="m-score-btns" role="radiogroup" aria-label="Level for ' +
    MC.esc(row.name) +
    '">' +
    MC.levelButtonsHTML({
      order: [...levelOrder(cell.classId)],
      level: now.level,
      mod: now.mod,
      mixed: now.mixed,
      action: 'm-grade-score',
      attrs: rowIds,
    }) +
    '</div></div>'
  );
}
// The points control: − 17.5 / 24 +, and the percent under it. `who`: the student or the group.
// html-safe: names go through MC.esc; ids and numbers are ours
export function _pointsHtml(cell: Cell, piece: Assessment, who: string, rows: readonly CompetencyRow[]) {
  const sid = cell.studentId;
  const aid = cell.assessmentId;
  const box = readScoreBox(cell.classId, sid, aid);
  const max = box.outOf;
  const ids = ' data-sid="' + sid + '" data-aid="' + aid + '" data-max="' + max + '"';
  const lines = rows.map(row => '<div class="m-score-tag-label">' + _tagNameHtml(row) + '</div>').join('');
  return (
    '<div class="m-score-group m-pts-group" data-sid="' +
    sid +
    '" data-aid="' +
    aid +
    '">' +
    lines +
    '<div class="m-pts-row"><button type="button" class="m-pts-step" data-action="m-grade-points-dec"' +
    ids +
    ' aria-label="Minus 1">\u2212</button>' +
    '<input class="m-pts-input" type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off" placeholder="\u2014" aria-label="Points for ' +
    MC.esc(who) +
    ', out of ' +
    max +
    '" id="m-pts-' +
    sid +
    '-' +
    aid +
    '"' +
    ids +
    ' value="' +
    box.text +
    '"><span class="m-pts-of">/ ' +
    max +
    '</span><button type="button" class="m-pts-step" data-action="m-grade-points-inc"' +
    ids +
    ' aria-label="Plus 1">+</button></div>' +
    '<div class="m-pts-result"><span class="m-pts-pct" id="m-pts-pct-' +
    sid +
    '-' +
    aid +
    '">' +
    pointsPctHtml(readMark(cell).points, Number(max), 0) +
    '</span>' +
    // The score times its Factor, as the desktop grader shows it: "= 20 / 24" for 5 / 6 at 4×.
    (piece.factor
      ? '<span class="m-pts-factored" id="m-pts-fac-' + sid + '-' + aid + '">' + MC.esc(box.factored) + '</span>'
      : '') +
    '</div></div>'
  );
}
/* ── Complete / Incomplete ──────────────────────────────── */
// html-safe: fixed markup; m is 'complete' or 'incomplete'.
export function _completionBtnsHtml(isComplete: boolean | null) {
  const mark = isComplete === null ? '' : isComplete ? 'complete' : 'incomplete';
  return (
    '<div class="m-cmp-btns">' +
    ['complete', 'incomplete']
      .map(function (m) {
        return (
          '<button class="m-cmp-btn m-cmp-' +
          m +
          (mark === m ? ' m-cmp-active' : '') +
          '" data-action="m-grade-completion" data-mark="' +
          m +
          '">' +
          (m === 'complete' ? '\u2713 Complete' : '\u2717 Incomplete') +
          '</button>'
        );
      })
      .join('') +
    '</div>'
  );
}
