// @ts-check
/* grade-card-writes.ts — a tap on a grading card: levels, checks, statuses, and Complete or Incomplete. */

import { readGradeUnits } from '../data-api/groups.ts';
import { type RowId, toCheckId, toRowId } from '../data-api/ids.ts';
import { type Cell, type Level, readMark, type Status } from '../data-api/marks.ts';
import { givePhoneLevel, givePhoneSign, typePhoneTick } from '../data-api/phoneLevels.ts';
import { typeComplete, typeStatus } from '../data-api/typed.ts';
import { normalizeScoreMod } from '../shared/constants.ts';
import { _paintCard, _refreshCard, _updateGraded } from './grade-card-paint.ts';
import { _completionBtnsHtml, _statusCode } from './grade-card-rows.ts';
import { _saveComments } from './grade-card-typed.ts';
import { MGradeLook } from './grade-look.ts';
import { _syncReturnBar } from './grade-return-bar.ts';
import { _critState, _findCriterion, _keyNow, _tagState } from './grade-rubric.ts';
import { _redrawSwiper } from './grade-screen.ts';
import { Grading, cellOf } from './grade-shared.ts';

const MC = window.MComponents;

// A level given or taken off: the row's buttons, the progress line and the bar. Saves are silent, clearing included: a
// toast over the card got in the way (Colin, 2026-11-05).
function _afterLevel(cell: Cell) {
  MC.haptic();
  _paintCard(cell.classId, cell.studentId, cell.assessmentId);
  _updateGraded(cell.classId, cell.assessmentId, cell.studentId);
  _syncReturnBar();
}
const _asLevel = (level: number, plusMinus: number) => ({ level: level, plusMinus: plusMinus }) as Level;

/* A level tapped on a criterion; tapping the active one clears it. `key`: on a Six-Point rubric, its own score. */
export function setCriterionScore(cid: string, sid: string, aid: string, critId: string, key: number) {
  const found = _findCriterion(cid, aid, critId);
  const level = found && found.marking.levels.find(one => one.key === key);
  if (!found || !level) return;
  const cell = cellOf(cid, sid, aid);
  const row = found.row.id;
  const given = _keyNow(cell, row) === key ? null : _asLevel(level.level, level.plusMinus);
  givePhoneLevel(cell, row, given);
  _afterLevel(cell);
}
// − or + on a level. Tapping the active one again clears it.
function _setSign(cell: Cell, row: RowId, now: PhoneLevelState, mod: number) {
  if (!(now.level > 0) || now.mixed) return;
  const next = now.mod === mod ? 0 : mod;
  if (normalizeScoreMod(now.level, next) !== next) return;
  givePhoneSign(cell, row, _asLevel(now.level, next));
  _afterLevel(cell);
}
export function setCriterionMod(cid: string, sid: string, aid: string, critId: string, mod: number) {
  const found = _findCriterion(cid, aid, critId);
  if (!found || found.marking.hasOwnLevels) return;
  const cell = cellOf(cid, sid, aid);
  _setSign(cell, found.row.id, _critState(cell, found.row.id), mod);
}
export function setScoreMod(cid: string, sid: string, aid: string, tid: string, mod: number) {
  const cell = cellOf(cid, sid, aid);
  _setSign(cell, toRowId(tid), _tagState(cell, tid), mod);
}
export function toggleChecklist(cid: string, sid: string, aid: string, critId: string) {
  const key = sid + ':' + aid + ':' + critId;
  if (Grading._openChecks[key]) delete Grading._openChecks[key];
  else Grading._openChecks[key] = true;
  _refreshCard(cid, sid, aid);
}
/* A box ticked or cleared: it is saved, then the level the boxes suggest, unless the teacher picked a different one
       by hand. */
export function tickCheck(cid: string, sid: string, aid: string, critId: string, checkId: string, on: boolean) {
  const found = _findCriterion(cid, aid, critId);
  if (!found) return;
  const row = found.row.id;
  const cell = cellOf(cid, sid, aid);
  typePhoneTick(cell, row, toCheckId(checkId), on);
  MC.haptic();
  _refreshCard(cid, sid, aid);
  _updateGraded(cid, aid, sid);
  _syncReturnBar();
}
/* ── Score a student (auto-save) ────────────────────────────── */
/* A level tapped on a competency; tapping the active one clears it. On rubric work it goes to every criterion that feeds
   the competency. */
export function setScore(cid: string, sid: string, aid: string, tid: string, score: number) {
  const cell = cellOf(cid, sid, aid);
  const now = _tagState(cell, tid);
  const cleared = !score || (now.level === score && !now.mixed);
  givePhoneLevel(cell, toRowId(tid), cleared ? null : _asLevel(score, 0));
  _afterLevel(cell);
}

const _STATUSES: Record<string, Status> = { NS: 'missing', EXC: 'excused', LATE: 'late' };

export function setStatus(cid: string, sid: string, aid: string, status: string) {
  const cell = cellOf(cid, sid, aid);
  const current = _statusCode(cell) || null;
  const newStatus = current === status ? null : status;
  // Missing and Excused work takes no comment on a criterion: what is typed goes first.
  _saveComments(cid, sid);
  // Any status can go on any work (Colin, 2026-12-16); a score already there stays.
  typeStatus(cell, newStatus ? _STATUSES[newStatus] : null);
  MC.haptic();

  // The card draws again: its chip, and the levels dimmed. Late does not disable grading.
  _refreshCard(cid, sid, aid);
  if (newStatus === 'NS') _updateGraded(cid, aid);
  // Group work: a member's status can change whose grade the card shows.
  if (readGradeUnits(cell.classId, cell.assessmentId)) _redrawSwiper(cid, aid);
  _syncReturnBar();
  // Undo is the same tap again: it sets back the status that was, or takes this one off.
  MGradeLook.statusUndo(cid, sid, aid, current, newStatus, () =>
    setStatus(cid, sid, aid, (current || newStatus) as string),
  );
}
// Tapping the active mark again clears it.
export function setCompletion(cid: string, sid: string, aid: string, mark: string | null | undefined) {
  const cell = cellOf(cid, sid, aid);
  const tapped = mark === 'complete';
  typeComplete(cell, readMark(cell).complete === tapped ? null : tapped);
  MC.haptic();
  const group = document.querySelector('.m-cmp-group[data-sid="' + sid + '"][data-aid="' + aid + '"]');
  // html-safe: _completionBtnsHtml is fixed markup
  if (group) group.innerHTML = _completionBtnsHtml(readMark(cell).complete);
  _updateGraded(cid, aid, sid);
  _syncReturnBar();
}
