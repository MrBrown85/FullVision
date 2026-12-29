// @ts-check
/* grade-card-writes.ts — a tap on a grading card: levels, checks, statuses, Complete or Incomplete, and undo. */

import { Grader } from '../shared/grader.ts';
import { Grading, _assessmentById } from './grade-shared.ts';
import { MGradeLook } from './grade-look.ts';
import { RubricChecks } from '../shared/rubric-checks.ts';
import { _completionBtnsHtml } from './grade-card-rows.ts';
import { _critState, _currentEntry, _findCriterion, _isSix, _rubricRowState, _sixNow } from './grade-rubric.ts';
import { _paintCard, _refreshCard, _syncModBtns, _updateGraded } from './grade-card-paint.ts';
import { _redrawSwiper } from './grade-screen.ts';
import { _syncReturnBar } from './grade-return-bar.ts';
import { _writeCriterion, _writeKeys, _writeSix } from './grade-card-keys.ts';

const MC = window.MComponents;

function _setRubricRowScore(
  cid: string,
  sid: string,
  assessment: FvAssessment,
  tid: string,
  state: PhoneLevelState,
  level: number,
) {
  var cleared = state.level === level && !state.mixed;
  _writeKeys(cid, sid, assessment, rubricRowScoreKeys(cid, assessment, tid), cleared ? 0 : level, 0);
  MC.haptic();
  _paintCard(cid, sid, assessment);
  _updateGraded(cid, assessment.id, sid);
  _syncReturnBar();
}
// Tapping the active + or − again clears it.
function _setRubricRowMod(
  cid: string,
  sid: string,
  assessment: FvAssessment,
  tid: string,
  state: PhoneLevelState,
  mod: number,
) {
  if (!(state.level > 0) || state.mixed) return;
  var next = state.mod === mod ? 0 : mod;
  if (normalizeScoreMod(state.level, next) !== next) return;
  _writeKeys(cid, sid, assessment, rubricRowScoreKeys(cid, assessment, tid), state.level, next, true);
  MC.haptic();
  _paintCard(cid, sid, assessment);
  _syncReturnBar();
}
/* A level tapped on a criterion; tapping the active one clears it. */
export function setCriterionScore(cid: string, sid: string, aid: string, critId: string, level: number) {
  var found = _findCriterion(cid, aid, critId);
  if (!found) return;
  var state = _critState(cid, sid, aid, found.crit);
  // On a Six-Point rubric `level` is the score, 1 to 6.
  if (_isSix(found.rubric)) {
    if (!RubricScale.isKey(found.rubric, level)) return;
    _writeSix(cid, sid, found, _sixNow(found.rubric, state) === level ? 0 : level);
    MC.haptic();
    _paintCard(cid, sid, found.assessment);
    _updateGraded(cid, aid, sid);
    _syncReturnBar();
    return;
  }
  var cleared = state.level === level && !state.mixed;
  _writeCriterion(cid, sid, found, cleared ? 0 : level, 0);
  MC.haptic();
  _paintCard(cid, sid, found.assessment);
  _updateGraded(cid, aid, sid);
  _syncReturnBar();
}
// Tapping the active + or − again clears it.
export function setCriterionMod(cid: string, sid: string, aid: string, critId: string, mod: number) {
  var found = _findCriterion(cid, aid, critId);
  if (!found || _isSix(found.rubric)) return;
  var state = _critState(cid, sid, aid, found.crit);
  if (!(state.level > 0) || state.mixed) return;
  var next = state.mod === mod ? 0 : mod;
  if (normalizeScoreMod(state.level, next) !== next) return;
  _writeCriterion(cid, sid, found, state.level, next, true);
  MC.haptic();
  _paintCard(cid, sid, found.assessment);
  _syncReturnBar();
}
export function toggleChecklist(cid: string, sid: string, aid: string, critId: string) {
  var key = sid + ':' + aid + ':' + critId;
  if (Grading._openChecks[key]) delete Grading._openChecks[key];
  else Grading._openChecks[key] = true;
  _refreshCard(cid, sid, aid);
}
/* A box ticked or cleared: save it, then write the level the boxes suggest
       unless the teacher picked a different one by hand. */
export function tickCheck(cid: string, sid: string, aid: string, critId: string, checkId: string, on: boolean) {
  var found = _findCriterion(cid, aid, critId);
  if (!found) return;
  var before = getRubricCheckIds(cid, sid, aid);
  var after = Grader.setTick(cid, sid, aid, checkId, on);
  var state = _critState(cid, sid, aid, found.crit);
  if (_isSix(found.rubric)) {
    var nowSix = _sixNow(found.rubric, state);
    var nextSix = RubricChecks.levelAfterTick(found.crit, nowSix, before, after);
    if (nextSix !== nowSix) _writeSix(cid, sid, found, nextSix);
  } else {
    var next = RubricChecks.levelAfterTick(found.crit, state.level, before, after);
    if (next !== state.level) _writeCriterion(cid, sid, found, next, 0);
  }
  MC.haptic();
  _refreshCard(cid, sid, aid);
  _updateGraded(cid, aid, sid);
  _syncReturnBar();
}
// Tapping the active + or − again clears it.
export function setScoreMod(cid: string, sid: string, aid: string, tid: string, mod: number) {
  var rowAssessment = _assessmentById(cid, aid);
  var rowState = rowAssessment ? _rubricRowState(cid, sid, rowAssessment, tid) : null;
  if (rowState) return _setRubricRowMod(cid, sid, rowAssessment, tid, rowState, mod);
  var e = _currentEntry(cid, sid, aid, tid);
  if (!e || !(e.score > 0)) return;
  var next = normalizeScoreMod(e.score, e.mod) === mod ? 0 : mod;
  if (normalizeScoreMod(e.score, next) !== next) return;
  Grading._undoStack.push({ cid: cid, sid: sid, aid: aid, tid: tid, prev: [JSON.parse(JSON.stringify(e))] });
  if (Grading._undoStack.length > 20) Grading._undoStack.shift();
  Grader.setPlusMinusOnPhone(cid, sid, aid, tid, e.score, next, e.note || '');
  MC.haptic();
  _syncModBtns(cid, sid, aid, tid);
  _syncReturnBar();
}
/* ── Score a student (auto-save) ────────────────────────────── */
export function setScore(cid: string, sid: string, aid: string, tid: string, score: number) {
  var rowAssessment = _assessmentById(cid, aid);
  var rowState = rowAssessment ? _rubricRowState(cid, sid, rowAssessment, tid) : null;
  if (rowState) return _setRubricRowScore(cid, sid, rowAssessment, tid, rowState, score);
  var allScores = getScores(cid);
  var stScores = allScores[sid] || [];

  // Save previous state for undo
  var prevEntries = stScores.filter(function (s: FvScoreEntry) {
    return s.assessmentId === aid && s.tagId === tid;
  });
  Grading._undoStack.push({
    cid: cid,
    sid: sid,
    aid: aid,
    tid: tid,
    prev: JSON.parse(JSON.stringify(prevEntries)),
  });
  if (Grading._undoStack.length > 20) Grading._undoStack.shift();

  // Toggle off: tapping the already-active level clears the score.
  // Score stored as 0 ('no score' to calculators; all level buttons become
  // inactive because none of them has data-score="0"). Tapping the level
  // again puts it back.
  var existing = prevEntries[prevEntries.length - 1];
  var cleared = existing && existing.score === score;
  if (cleared) score = 0;

  Grader.setLevelOnPhone(cid, sid, aid, tid, score);
  MC.haptic();

  // The row's buttons; when cleared (score=0) none is chosen.
  _syncModBtns(cid, sid, aid, tid);

  // Update thumbnail graded state
  _updateGraded(cid, aid, sid);
  _syncReturnBar();

  // Saves are silent, clearing included: the buttons show the result and
  // a toast over the card got in the way (Colin, 2026-11-05).
}
export function setStatus(cid: string, sid: string, aid: string, status: string) {
  var current = getAssignmentStatus(cid, sid, aid);
  var newStatus = current === status ? null : status;
  // Any status can go on any work (Colin, 2026-12-16); a score already there stays.
  if (!canSetAssignmentStatus(cid, sid, aid, newStatus)) return;
  // The desktop's rule (data-scoring.js applyAssignmentStatus): NS on unscored
  // proficiency work writes a 0 for each competency; clearing NS restores nothing.
  var clearsScores = Grader.setStatus(cid, sid, aid, newStatus);
  MC.haptic();

  // The card draws again: its chip, and the levels dimmed (or cleared, as
  // the desktop's rule does on Missing). Late does not disable grading.
  _refreshCard(cid, sid, aid);
  if (newStatus === 'NS' && clearsScores) _updateGraded(cid, aid);
  // Group work: a member's status can change whose grade the card shows.
  var a = getAssignedAssessments(cid).find(function (x: FvAssessment) {
    return x.id === aid;
  });
  if (groupGradingUnits(cid, a, [])) _redrawSwiper(cid, aid);
  _syncReturnBar();
  // Undo is the same tap again: it sets back the status that was, or takes this one off.
  MGradeLook.statusUndo(cid, sid, aid, current, newStatus, () => setStatus(cid, sid, aid, current || newStatus));
}
export function undoLastScore() {
  var entry = Grading._undoStack[Grading._undoStack.length - 1] as PhoneUndoEntry;
  if (!entry) return;
  // Such work takes no score: undoing it there lost the new score and the old.
  if (isScoreLocked(entry.cid, entry.sid, entry.aid))
    return MC.showToast('Take off Missing or Excused to undo this score');
  Grading._undoStack.pop();
  if (entry.multi) return _undoCriterion(entry);
  var prev = entry.prev as FvScoreEntry[];
  var allScores = getScores(entry.cid);
  var beforeScores = structuredClone(allScores);
  var stScores = (allScores[entry.sid] || []).filter(function (s: FvScoreEntry) {
    return !(s.assessmentId === entry.aid && s.tagId === entry.tid);
  });
  // Restore previous entries
  prev.forEach(function (p: FvScoreEntry) {
    stScores.push(p);
  });
  allScores[entry.sid] = stScores;
  Grader.undoOnPhone(entry.cid, entry.sid, entry.aid, beforeScores, allScores);

  _syncModBtns(entry.cid, entry.sid, entry.aid, entry.tid as string);
  _updateGraded(entry.cid, entry.aid, entry.sid);
  MC.showToast('Score reverted');
}
/* A criterion's change, put back on every key it wrote. */
function _undoCriterion(entry: PhoneUndoEntry) {
  var allScores = getScores(entry.cid);
  var beforeScores = structuredClone(allScores);
  var tids = (entry.multi as PhoneUndoStep[]).map(function (m: { tid: string; prev: FvScoreEntry[] }) {
    return m.tid;
  });
  var stScores = (allScores[entry.sid] || []).filter(function (s: FvScoreEntry) {
    return !(s.assessmentId === entry.aid && tids.indexOf(s.tagId as string) >= 0);
  });
  (entry.multi as PhoneUndoStep[]).forEach(function (m: { tid: string; prev: FvScoreEntry[] }) {
    m.prev.forEach(function (p: FvScoreEntry) {
      stScores.push(p);
    });
  });
  allScores[entry.sid] = stScores;
  Grader.undoOnPhone(entry.cid, entry.sid, entry.aid, beforeScores, allScores);
  _refreshCard(entry.cid, entry.sid, entry.aid);
  _updateGraded(entry.cid, entry.aid, entry.sid);
  MC.showToast('Score reverted');
}
// Tapping the active mark again clears it.
export function setCompletion(cid: string, sid: string, aid: string, mark: string | null | undefined) {
  var next = getCompletionMark(cid, sid, aid) === mark ? null : mark;
  Grader.setMark(cid, sid, aid, next);
  MC.haptic();
  var group = document.querySelector('.m-cmp-group[data-sid="' + sid + '"][data-aid="' + aid + '"]');
  if (group) group.innerHTML = _completionBtnsHtml(next);
  _updateGraded(cid, aid, sid);
  _syncReturnBar();
}
