// @ts-check
/* data-write-scores.js — Score and status saves: one score cell, one status, sent to the server. Moved from shared/data.js
   on 2026-12-04 with scripts/split/cut.mjs, as text, unchanged. A plain script: it
   loads right before data.js on every page that loads that. */

/* Efficient single-score write — upserts one row to scores table + updates cache */
/* `mod` is the level's + or − (1 or −1). Leaving it out means none, so
   picking a level clears a + or − it had before. */
/* The type a new score is saved with. It follows the assessment the way
   calc.js buckets a score (getTagProficiency): work in a category counts
   as summative; otherwise the assessment's own type, formative when it has
   none. Desktop and phone both save through this, so a score saved on one
   reads the same on the other and after a reload. */
import { _addScoreParams } from './score-own-total.ts';

export function scoreTypeFor(assessment: Partial<FvAssessment> | null | undefined) {
  if (!assessment) return 'summative';
  if (getAssessmentCategoryId(assessment)) return 'summative';
  return assessment.type || 'formative';
}

/* Keep a class's scores after a change to one student's, and give back that student when the change can have moved no
   one else's grade (bumpGradeData): the scores are the ones the class's grades were worked out from. */
export function _keepScores(cid: string, sid: string, scores: Record<string, FvScoreEntry[]>) {
  const same = _cache.scores[cid] === scores;
  _cache.scores[cid] = scores;
  return same ? sid : undefined;
}

/* While one typed mark saves (_saveScoresOnce): each text the class's scores would have been saved as, and each change's
   send to the server, which waits until the last text is saved. */
export let _heldScores: { texts: string[]; sends: (() => boolean)[] } | null = null;
export function _holdScores(held: typeof _heldScores) {
  return (_heldScores = held);
}

/* Queues one saved score for the server and tells this teacher's other tabs. False when the outbox had no room: the
   server won't get this score, so the baseline mustn't say it has, and the caller hears it didn't save. */
function _sendScore(
  cid: string,
  sid: string,
  aid: string,
  tid: string,
  scoreVal: number | null,
  note: string,
  nextMod: number,
  scores: Record<string, FvScoreEntry[]>,
) {
  var refusals = _writeRefusals;
  if (_writesEnabled()) {
    _persistScoreToCanonical(cid, sid, aid, tid, scoreVal, note, nextMod);
    if (_writeRefusals !== refusals) return false;
    _rememberScoreCell(cid, sid, aid, tid, scores);
  }
  _broadcastChange(cid, 'scores');
  return true;
}

export function _upsertScoreOne(
  cid: string,
  sid: string,
  aid: string,
  tid: string,
  scoreVal: number | null,
  date: string,
  type: string,
  note: string,
  mod: number | null,
): boolean | undefined {
  var isRow = !!_rubricCriterionById(cid, _assessmentById(cid, aid), tid);
  var nextMod = isRow ? rubricScoreMod(scoreVal, mod) : normalizeScoreMod(scoreVal, mod);
  // Update cache blob
  const scores = getScores(cid);
  if (!scores[sid]) scores[sid] = [];
  var cellWas = _cellEntries(scores, sid, aid); // for the Draft and Returned rule
  const existing = scores[sid].find(function (e: FvScoreEntry) {
    return e.assessmentId === aid && e.tagId === tid;
  });
  if (existing) {
    if (existing.score === scoreVal && (existing.mod || 0) === nextMod) return true; // no change
    existing.score = scoreVal;
    if (nextMod) existing.mod = nextMod;
    else delete existing.mod;
    if (date) existing.date = date;
    // Callers pass '' for "no comment given"; picking a level keeps the
    // overall comment (saveScoreComment is how it changes or clears).
    if (note) existing.note = note;
  } else {
    var entry: FvScoreEntry = {
      id: sid + ':' + aid + ':' + tid,
      assessmentId: aid,
      tagId: tid,
      score: scoreVal,
      date: date || courseToday(cid),
      type: type || 'summative',
      note: note || '',
      created: new Date().toISOString(),
    };
    if (nextMod) entry.mod = nextMod;
    scores[sid].push(entry);
  }
  const only = _keepScores(cid, sid, scores);
  var gradesWere = _gradeBefore(cid, 'scores', sid, aid, cellWas);
  var lsOk = _saveCopy('scores', cid, JSON.stringify(scores), undefined, only);
  _gradeAfter(cid, gradesWere, scores);
  // A realtime refresh that started before this edit must not overwrite it.
  _markLocalWrite('scores', cid, only);

  const send = () => _sendScore(cid, sid, aid, tid, scoreVal, note, nextMod, scores) && lsOk;
  return _heldScores ? _heldScores.sends.push(send) > 0 : send();
}

/* Advance the scores baseline for one cell only. Taking the whole cache
   would also mark as sent any other cell whose write was rejected. */
export function _rememberScoreCell(
  cid: string,
  sid: string,
  aid: string,
  tid: string | undefined,
  scores: Record<string, FvScoreEntry[]>,
) {
  if (!_hasServerState('scores', cid)) return;
  var base = _serverState.scores![cid];
  var entries = (base[sid] || []).filter(function (e: FvScoreEntry) {
    return !(e && e.assessmentId === aid && e.tagId === tid);
  });
  (scores[sid] || []).forEach(function (e: FvScoreEntry) {
    if (e && e.assessmentId === aid && e.tagId === tid) entries.push(_cloneValue(e));
  });
  if (entries.length) base[sid] = entries;
  else delete base[sid];
}

/* A toast here confused teachers more than it helped (Oct 2026); failed
   writes stay in the outbox and the console. */
export function _reportScoreWriteFailure(rpc: string, error: unknown) {
  console.warn(rpc + ' failed:', error);
}

/* v2 per-cell / per-tag / per-criterion score write. Rubric work is scored
   by criterion id (rubric_score); a competency key on rubric work is a stale
   entry from before 2026-10-29 and sends nothing, so it can never reach a
   criterion the teacher didn't touch.

   P6.4 audit (2026-05-01): every UI call site to upsertScore was traced and
   confirmed to pass (a) a truthy tid sourced from a tag column / data-tid /
   tagIds array, and (b) a numeric scoreVal (0 for clear, 1-4 for proficiency,
   integer ≥0 for points). The `_isUuid(tid)` and `intVal != null` checks
   below are therefore defensive: when tid is non-UUID we can't link a tag
   score to a non-existent canonical tag row anyway (skipping is correct);
   when intVal is null (only reachable from non-UI callers with explicit
   nulls, e.g. test fixtures) there's no value to write. Both conditions
   together represent "skip dispatch, but cache + LS still wrote correctly". */
export function _persistScoreToCanonical(
  cid: string,
  sid: string,
  aid: string,
  tid: string,
  scoreVal: number | string | null | undefined,
  note: string | null | undefined,
  mod?: number | null | undefined,
) {
  // A local id whose create is queued is sent too: the write waits behind
  // the create in the outbox and is re-keyed when it lands.
  if (!_isSendableId(sid) || !_isSendableId(aid)) return;
  var sb = getSupabase();
  if (!sb) return;
  var intVal = scoreVal === '' || scoreVal == null ? null : Number(scoreVal);

  if ((_isSendableId(tid) || isUnlinkedTag(tid)) && intVal != null) {
    var assessment = _assessmentById(cid, aid);
    var criterion = _rubricCriterionById(cid, assessment, tid);
    var assessmentTagIds = (assessment && (assessment.tagIds || assessment.tag_ids)) || [];
    var isAssessmentTag = assessmentTagIds.indexOf(tid) >= 0;
    var isPoints = isPointsScored(assessment);
    var isRubric = !isPoints && !!(assessment && (assessment.rubricId || assessment.rubric_id));
    var ops = [];
    var modifier = isRubric ? rubricScoreMod(intVal, mod) : normalizeScoreMod(intVal, mod);
    // A criterion comment typed before the level was chosen waits in the
    // cache; it goes up with the level. Null leaves the server's comment.
    var criterionComment = _rubricCriterionCommentFor(cid, sid, aid, tid) || null;
    var criterionBeyond = _rubricCriterionNoteFor(cid, sid, aid, tid, 'critBeyond') || null;
    if (criterion) {
      ops.push({
        rpc: 'upsert_rubric_score',
        params: _withOwnLine(cid, sid, aid, tid, {
          p_enrollment_id: sid,
          p_assessment_id: aid,
          p_criterion_id: tid,
          p_value: intVal,
          p_modifier: modifier,
          p_comment: criterionComment,
          p_beyond: criterionBeyond,
        }),
      });
    } else if (isRubric) {
      // A competency key on rubric work is a stale entry: nothing to send.
      // Any other key is a criterion this device can't match yet (the
      // rubric still loading, or attached in another tab): it goes up as
      // one, and the server checks it belongs to the assessment's rubric.
      if (isAssessmentTag || getTagById(cid, tid)) return;
      ops.push({
        rpc: 'upsert_rubric_score',
        params: _withOwnLine(cid, sid, aid, tid, {
          p_enrollment_id: sid,
          p_assessment_id: aid,
          p_criterion_id: tid,
          p_value: intVal,
          p_modifier: modifier,
          p_comment: criterionComment,
          p_beyond: criterionBeyond,
        }),
      });
    } else if (isPoints || isUnlinkedTag(tid) || (assessment && !isAssessmentTag)) {
      // An unlinked assessment's single score. On proficiency work 0 clears
      // it; on points and Complete/Incomplete work 0 is a score.
      var cellValue = isUnlinkedTag(tid) && intVal === 0 && !isPointsScored(assessment) ? null : intVal;
      // A proficiency score as a whole takes + / − like a competency's (score.modifier); points work sends
      // none, and its own total only when it has one (_addScoreParams, score-own-total.js).
      var scoreParams = { p_enrollment_id: sid, p_assessment_id: aid, p_value: cellValue };
      if (cellValue != null) _addScoreParams(scoreParams, cid, sid, aid, isPoints, modifier);
      ops.push({ rpc: 'upsert_score', params: scoreParams });
    } else {
      ops.push({
        rpc: 'upsert_tag_score',
        params: {
          p_enrollment_id: sid,
          p_assessment_id: aid,
          p_tag_id: tid,
          p_value: intVal,
          p_modifier: modifier,
          p_comment: criterionComment,
        },
      });
    }
    ops.forEach(function (op) {
      _trackPendingSync(
        _writeRpc(op.rpc, op.params).then(function (res: { error?: unknown }) {
          if (res.error) _reportScoreWriteFailure(op.rpc, res.error);
        }),
      );
    });
  }

  // Comment-only updates: route to save_score_comment (no value change). The
  // legacy per-tag comment is collapsed onto the parent score row in v2 —
  // comments live on Score, not on TagScore/RubricScore.
  if (note != null && note !== '') {
    _trackPendingSync(
      _writeRpc('save_score_comment', {
        p_enrollment_id: sid,
        p_assessment_id: aid,
        p_comment: note,
      }).then(function (res: { error?: unknown }) {
        if (res.error) console.warn('save_score_comment failed:', res.error);
      }),
    );
  }
}

export function _persistStatusDiffToCanonical(
  prev: Record<string, string | null> | null | undefined,
  next: Record<string, string | null> | null | undefined,
) {
  var sb = getSupabase();
  if (!sb) return;
  var keys: Record<string, boolean> = {};
  Object.keys(prev || {}).forEach(function (key) {
    keys[key] = true;
  });
  Object.keys(next || {}).forEach(function (key) {
    keys[key] = true;
  });
  Object.keys(keys).forEach(function (key) {
    var before = (prev || {})[key] || null;
    var after = (next || {})[key] || null;
    if (before === after) return;
    var parts = key.split(':');
    if (parts.length < 2) return;
    var enrollmentId = parts[0];
    var assessmentId = parts.slice(1).join(':');
    if (!_isSendableId(enrollmentId) || !_isSendableId(assessmentId)) return;
    _trackPendingSync(
      _writeRpc('set_score_status', {
        p_enrollment_id: enrollmentId,
        p_assessment_id: assessmentId,
        p_status: after || null,
      }).then(function (res: { error?: unknown }) {
        if (res.error) console.warn('set_score_status RPC failed:', res.error);
      }),
    );
  });
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  scoreTypeFor,
  _upsertScoreOne,
  _rememberScoreCell,
  _reportScoreWriteFailure,
  _persistScoreToCanonical,
  _persistStatusDiffToCanonical,
});
