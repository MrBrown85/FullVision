// @ts-check
/* data-report-notes.js — Report notes: rubric criterion notes, competency comments, overall comment, note for the report. Moved from shared/data.js
   on 2026-12-03 with scripts/split/cut.mjs, as text, unchanged. A plain script: it
   loads right before data.js on every page that loads that. */

/* ── Rubric criterion notes ────────────────────────────────────────────
   Two notes on one criterion of a rubric assessment, printed under that
   row on the rubric handout (teacher/rubric-print.js):
   - the comment ("Work On" on a single-point rubric): rubric_score.comment,
     cached as `critNote`;
   - Went Beyond, single-point rubrics only: rubric_score.beyond, cached as
     `critBeyond`.
   Each is set on every score key the criterion fans out to. */
/** @type {Record<string, string>} */
export var _CRITERION_NOTE_PARAMS = { critNote: 'p_comment', critBeyond: 'p_beyond' };
/* The line for one student on pair or group work: rubric_score.own_comment,
   cached as `critOwn`, saved for that student only (never through
   _groupWrite) and kept when the group's grade is copied to them. It is
   sent only when there is one, or when it is being cleared: the server
   keeps its own when the param is left out. */
export var _CRITERION_OWN_PARAM = 'p_own_comment';
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} tid
 * @param {Record<string, unknown>} params
 */
export function _withOwnLine(cid, sid, aid, tid, params) {
  var own = _rubricCriterionNoteFor(cid, sid, aid, tid, 'critOwn');
  if (own) params[_CRITERION_OWN_PARAM] = own;
  return params;
}

/* The cached note (`field`) for the criterion holding score key `tid`. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} tid
 * @param {string} field
 */
export function _rubricCriterionNoteFor(cid, sid, aid, tid, field) {
  var entries = getScores(cid)[sid] || [];
  var entry = entries.find(function (/** @type {FvScoreEntry} */ e) {
    return e && e.assessmentId === aid && e.tagId === tid;
  });
  return entry && entry[field] ? entry[field] : '';
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} tid
 */
export function _rubricCriterionCommentFor(cid, sid, aid, tid) {
  return _rubricCriterionNoteFor(cid, sid, aid, tid, 'critNote');
}

/* The criterion's note, from whichever of its keys holds one. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {{ id?: string } | null | undefined} criterion
 * @param {string} field
 */
export function _getRubricCriterionNote(cid, sid, aid, criterion, field) {
  var keys = rubricCriterionScoreKeys(criterion);
  for (var i = 0; i < keys.length; i++) {
    var note = _rubricCriterionNoteFor(cid, sid, aid, keys[i], field);
    if (note) return note;
  }
  return '';
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {{ id?: string } | null | undefined} criterion
 */
export function getRubricCriterionComment(cid, sid, aid, criterion) {
  return _getRubricCriterionNote(cid, sid, aid, criterion, 'critNote');
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {{ id?: string } | null | undefined} criterion
 */
export function getRubricCriterionBeyond(cid, sid, aid, criterion) {
  return _getRubricCriterionNote(cid, sid, aid, criterion, 'critBeyond');
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {{ id?: string } | null | undefined} criterion
 */
export function getRubricCriterionOwn(cid, sid, aid, criterion) {
  return _getRubricCriterionNote(cid, sid, aid, criterion, 'critOwn');
}

/* Save (or clear, with '') one note on one criterion. The cache changes at
   once and the server row follows; with no level yet the row holds only
   its notes (rubric_score.value null, migrations/20261027_score_comments.sql).
   The other note goes too, from the cache, as a level change sends both: the
   outbox keeps only the newest write to a criterion, so a Work On sent alone
   was lost behind a Went Beyond saved before it went. With none cached it is
   sent as null, which keeps the server's. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} criterionId
 * @param {unknown} text
 * @param {string} field
 */
export function _saveRubricCriterionNote(cid, sid, aid, criterionId, text, field) {
  var assessment = _assessmentById(cid, aid);
  var criterion = _rubricCriterionById(cid, assessment, criterionId);
  if (!criterion) return false;
  var note = (text == null ? '' : String(text)).trim();
  var scores = getScores(cid);
  if (!scores[sid]) scores[sid] = [];
  var cellWas = _cellEntries(scores, sid, aid);
  var level = 0;
  var mod = 0;
  var changed = false;
  rubricCriterionScoreKeys(criterion).forEach(function (tid) {
    var entry = scores[sid].find(function (/** @type {FvScoreEntry} */ e) {
      return e && e.assessmentId === aid && e.tagId === tid;
    });
    if (!entry) {
      if (!note) return;
      entry = {
        id: sid + ':' + aid + ':' + tid,
        assessmentId: aid,
        tagId: tid,
        score: 0,
        date: (assessment && assessment.date) || courseToday(cid),
        type: scoreTypeFor(assessment),
        note: '',
        created: new Date().toISOString(),
      };
      scores[sid].push(entry);
    }
    if ((entry[field] || '') !== note) changed = true;
    if (note) entry[field] = note;
    else delete entry[field];
    if (Number(entry.score) > 0 && !level) {
      level = Number(entry.score);
      mod = normalizeScoreMod(level, entry.mod);
    }
  });
  if (!changed) return true;
  _cache.scores[cid] = scores;
  var gradesWere = _gradeBefore(cid, 'scores', sid, aid, cellWas);
  var lsOk = _saveCopy('scores', cid, JSON.stringify(scores));
  _gradeAfter(cid, gradesWere, scores);
  _markLocalWrite('scores', cid);
  if (_writesEnabled() && _isSendableId(sid) && _isSendableId(aid) && _isSendableId(criterionId)) {
    /** @type {Record<string, unknown>} */
    var params = {
      p_enrollment_id: sid,
      p_assessment_id: aid,
      p_criterion_id: criterionId,
      p_value: level || null,
      p_modifier: mod,
    };
    Object.keys(_CRITERION_NOTE_PARAMS).forEach(function (/** @type {string} */ f) {
      params[_CRITERION_NOTE_PARAMS[f]] =
        f === field ? note : _getRubricCriterionNote(cid, sid, aid, criterion, f) || null;
    });
    var own = field === 'critOwn' ? note : _getRubricCriterionNote(cid, sid, aid, criterion, 'critOwn');
    if (own || field === 'critOwn') params[_CRITERION_OWN_PARAM] = own;
    _trackPendingSync(
      _writeRpc('upsert_rubric_score', params).then(function (/** @type {B20WriteResult} */ res) {
        if (res.error) _reportScoreWriteFailure('upsert_rubric_score', res.error);
      }),
    );
    rubricCriterionScoreKeys(criterion).forEach(function (tid) {
      _rememberScoreCell(cid, sid, aid, tid, scores);
    });
  }
  _broadcastChange(cid, 'scores');
  return lsOk;
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} criterionId
 * @param {unknown} text
 */
export function _saveRubricCriterionCommentOne(cid, sid, aid, criterionId, text) {
  return _saveRubricCriterionNote(cid, sid, aid, criterionId, text, 'critNote');
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} criterionId
 * @param {unknown} text
 */
export function _saveRubricCriterionBeyondOne(cid, sid, aid, criterionId, text) {
  return _saveRubricCriterionNote(cid, sid, aid, criterionId, text, 'critBeyond');
}
/* The line for one student under a group's criterion comment: theirs
   alone, so it is not a group write. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} criterionId
 * @param {unknown} text
 */
export function saveRubricCriterionOwn(cid, sid, aid, criterionId, text) {
  return _saveRubricCriterionNote(cid, sid, aid, criterionId, text, 'critOwn');
}

/* ── Competency comments ───────────────────────────────────────────────
   Feedback on one competency of work scored by competency levels (no
   rubric). It lives on tag_score.comment and, in the cache, as `critNote`
   on that competency's score entry, like a criterion's comment. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} tagId
 */
export function getTagComment(cid, sid, aid, tagId) {
  return _rubricCriterionCommentFor(cid, sid, aid, tagId);
}

/* Save (or clear, with '') a competency's comment. With no level yet the
   server row holds only the comment (tag_score.value null). */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} tagId
 * @param {unknown} text
 */
export function _saveTagCommentOne(cid, sid, aid, tagId, text) {
  var assessment = _assessmentById(cid, aid);
  var note = (text == null ? '' : String(text)).trim();
  var scores = getScores(cid);
  if (!scores[sid]) scores[sid] = [];
  var cellWas = _cellEntries(scores, sid, aid);
  var entry = scores[sid].find(function (/** @type {FvScoreEntry} */ e) {
    return e && e.assessmentId === aid && e.tagId === tagId;
  });
  if ((entry && entry.critNote ? entry.critNote : '') === note) return true;
  if (!entry) {
    entry = {
      id: sid + ':' + aid + ':' + tagId,
      assessmentId: aid,
      tagId: tagId,
      score: 0,
      date: (assessment && assessment.date) || courseToday(cid),
      type: scoreTypeFor(assessment),
      note: '',
      created: new Date().toISOString(),
    };
    scores[sid].push(entry);
  }
  if (note) entry.critNote = note;
  else delete entry.critNote;
  var level = Number(entry.score) > 0 ? Number(entry.score) : 0;
  _cache.scores[cid] = scores;
  var gradesWere = _gradeBefore(cid, 'scores', sid, aid, cellWas);
  var lsOk = _saveCopy('scores', cid, JSON.stringify(scores));
  _gradeAfter(cid, gradesWere, scores);
  _markLocalWrite('scores', cid);
  if (_writesEnabled() && _isSendableId(sid) && _isSendableId(aid) && _isSendableId(tagId)) {
    _trackPendingSync(
      _writeRpc('upsert_tag_score', {
        p_enrollment_id: sid,
        p_assessment_id: aid,
        p_tag_id: tagId,
        p_value: level || null,
        p_modifier: level ? normalizeScoreMod(level, entry.mod) : 0,
        p_comment: note,
      }).then(function (/** @type {B20WriteResult} */ res) {
        if (res.error) _reportScoreWriteFailure('upsert_tag_score', res.error);
      }),
    );
    _rememberScoreCell(cid, sid, aid, tagId, scores);
  }
  _broadcastChange(cid, 'scores');
  return lsOk;
}

/* ── Overall comment ───────────────────────────────────────────────────
   The teacher's comment on a whole piece of work: score.comment on the
   server and, in the cache, the `note` every score entry of that student
   and assessment carries. The rubric handout prints it. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 */
export function getScoreComment(cid, sid, aid) {
  var entry = (getScores(cid)[sid] || []).find(function (/** @type {FvScoreEntry} */ e) {
    return e && e.assessmentId === aid && e.note;
  });
  return entry ? String(entry.note) : '';
}

/* Change (or clear, with '') an overall comment. Work with no level or
   score yet gets an entry to carry it, under the key the loader gives a
   score row with no levels (_noteOnlyScoreKey); the server's
   save_score_comment makes the score row (value null) when there is none.
   On points and Complete/Incomplete work the entry's score is null, since
   a 0 there is a score. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {unknown} text
 */
export function _saveScoreCommentOne(cid, sid, aid, text) {
  var note = (text == null ? '' : String(text)).trim();
  var scores = getScores(cid);
  var cellWas = _cellEntries(scores, sid, aid);
  var entries = (scores[sid] || []).filter(function (/** @type {FvScoreEntry} */ e) {
    return e && e.assessmentId === aid;
  });
  if (!entries.length) {
    if (!note) return true;
    var assessment = _assessmentById(cid, aid);
    if (!assessment) return false;
    var key = _noteOnlyScoreKey(cid, assessment);
    var entry = {
      id: sid + ':' + aid + ':' + key,
      assessmentId: aid,
      tagId: key,
      score: isPointsScored(assessment) ? null : 0,
      date: assessment.date || courseToday(cid),
      type: scoreTypeFor(assessment),
      note: '',
      created: new Date().toISOString(),
    };
    if (!scores[sid]) scores[sid] = [];
    scores[sid].push(entry);
    entries = [entry];
  }
  if (getScoreComment(cid, sid, aid) === note) return true;
  entries.forEach(function (/** @type {FvScoreEntry} */ e) {
    e.note = note;
  });
  _cache.scores[cid] = scores;
  var gradesWere = _gradeBefore(cid, 'scores', sid, aid, cellWas);
  var lsOk = _saveCopy('scores', cid, JSON.stringify(scores));
  _gradeAfter(cid, gradesWere, scores);
  _markLocalWrite('scores', cid);
  if (_writesEnabled() && _isSendableId(sid) && _isSendableId(aid)) {
    _trackPendingSync(
      _writeRpc('save_score_comment', {
        p_enrollment_id: sid,
        p_assessment_id: aid,
        p_comment: note,
      }).then(function (/** @type {B20WriteResult} */ res) {
        if (res.error) _reportScoreWriteFailure('save_score_comment', res.error);
      }),
    );
    entries.forEach(function (/** @type {FvScoreEntry} */ e) {
      _rememberScoreCell(cid, sid, aid, e.tagId, scores);
    });
  }
  _broadcastChange(cid, 'scores');
  return lsOk;
}

/* ── Note for the Report ───────────────────────────────────────────────
   One line about what the student did on a piece of work, written about
   them ("linked the poster to the Act"), for the comment's best-piece
   sentence: score.report_note on the server and, in the cache, the
   `reportNote` every score entry of that student and assessment carries.
   Never printed on the rubric handout. At most 300 characters. */
export var REPORT_NOTE_MAX = 300;

/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 */
export function getScoreReportNote(cid, sid, aid) {
  var entry = (getScores(cid)[sid] || []).find(function (/** @type {FvScoreEntry} */ e) {
    return e && e.assessmentId === aid && e.reportNote;
  });
  return entry ? String(entry.reportNote) : '';
}

/* Change (or clear, with '') the note on work the student has a score
   entry for. With no entry there is nothing to write it on. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {unknown} text
 */
export function saveScoreReportNote(cid, sid, aid, text) {
  var note = (text == null ? '' : String(text)).replace(/\s+/g, ' ').trim().slice(0, REPORT_NOTE_MAX).trim();
  var scores = getScores(cid);
  var entries = (scores[sid] || []).filter(function (/** @type {FvScoreEntry} */ e) {
    return e && e.assessmentId === aid;
  });
  if (!entries.length) return false;
  if (getScoreReportNote(cid, sid, aid) === note) return true;
  // Batch E, E3: a regrade of a returned grade is open: the note it went out with is kept first.
  var gradeRow = getGradeReturn(cid, sid, aid);
  var heldRow = gradeRow ? GradeState.afterNote(gradeRow, getScoreReportNote(cid, sid, aid)) : null;
  if (heldRow && heldRow !== gradeRow) {
    var rows = Object.assign({}, getGradeReturns(cid));
    rows[aid] = Object.assign({}, rows[aid]);
    rows[aid][sid] = heldRow;
    _saveGradeReturns(cid, rows);
  }
  entries.forEach(function (/** @type {FvScoreEntry} */ e) {
    if (note) e.reportNote = note;
    else delete e.reportNote;
  });
  _cache.scores[cid] = scores;
  delete _returnedSets[cid];
  var lsOk = _saveCopy('scores', cid, JSON.stringify(scores));
  _markLocalWrite('scores', cid);
  if (_writesEnabled() && _isSendableId(sid) && _isSendableId(aid)) {
    _trackPendingSync(
      _writeRpc('save_score_report_note', {
        p_enrollment_id: sid,
        p_assessment_id: aid,
        p_note: note || null,
      }).then(function (/** @type {B20WriteResult} */ res) {
        if (res.error) _reportScoreWriteFailure('save_score_report_note', res.error);
      }),
    );
    entries.forEach(function (/** @type {FvScoreEntry} */ e) {
      _rememberScoreCell(cid, sid, aid, e.tagId, scores);
    });
  }
  _broadcastChange(cid, 'scores');
  return lsOk;
}

/* Clear Score: take `sid`'s entries under `keys` off `scores` (not saved).
   The Overall Comment and Note for the Report aren't the score, so they
   stay, on an entry with no score under the first key, as the server's
   clear_score keeps them on the score row. */
/**
 * @param {string} cid
 * @param {Record<string, FvScoreEntry[]>} scores
 * @param {string} sid
 * @param {FvAssessment} assessment
 * @param {(string | undefined)[]} keys
 */
export function clearScoreEntries(cid, scores, sid, assessment, keys) {
  var aid = assessment.id;
  var note = getScoreComment(cid, sid, aid);
  var reportNote = getScoreReportNote(cid, sid, aid);
  scores[sid] = (scores[sid] || []).filter(function (/** @type {FvScoreEntry} */ e) {
    return !(e && e.assessmentId === aid && keys.indexOf(e.tagId) >= 0);
  });
  var left = scores[sid].some(function (/** @type {FvScoreEntry} */ e) {
    return e && e.assessmentId === aid;
  });
  if ((note || reportNote) && !left) {
    /** @type {FvScoreEntry} */
    var entry = {
      id: sid + ':' + aid + ':' + keys[0],
      assessmentId: aid,
      tagId: keys[0],
      score: isPointsScored(assessment) ? null : 0,
      date: assessment.date || courseToday(cid),
      type: scoreTypeFor(assessment),
      note: note,
      created: new Date().toISOString(),
    };
    if (reportNote) entry.reportNote = reportNote;
    scores[sid].push(entry);
  }
  return scores;
}

/**
 * @param {string} sid
 * @param {FvScoreEntry | null | undefined} entry
 */
export function _scoreEntryKey(sid, entry) {
  if (!sid || !entry || !entry.assessmentId) return null;
  return [sid, entry.assessmentId, entry.tagId || ''].join(':');
}

/**
 * @param {FvScoreEntry | null | undefined} a
 * @param {FvScoreEntry | null | undefined} b
 */
export function _scoreEntryRemoteChanged(a, b) {
  if (!a || !b) return true;
  return (
    (a.score || 0) !== (b.score || 0) ||
    _modAndOwnTotal(a) !== _modAndOwnTotal(b) ||
    (a.note || '') !== (b.note || '') ||
    (a.critNote || '') !== (b.critNote || '') ||
    (a.critBeyond || '') !== (b.critBeyond || '') ||
    (a.critOwn || '') !== (b.critOwn || '')
  );
}

/** @param {Record<string, FvScoreEntry[]>} blob */
export function _scoreEntriesByKey(blob) {
  /** @type {Record<string, { sid: string, entry: FvScoreEntry & { assessmentId: string } }>} */
  var out = {};
  Object.keys(blob || {}).forEach(function (/** @type {string} */ sid) {
    (blob[sid] || []).forEach(function (/** @type {FvScoreEntry} */ entry) {
      var key = _scoreEntryKey(sid, entry);
      if (key) out[key] = { sid: sid, entry: /** @type {FvScoreEntry & { assessmentId: string }} */ (entry) };
    });
  });
  return out;
}

/**
 * @param {string} cid
 * @param {Record<string, FvScoreEntry[]> | null | undefined} prevBlob
 * @param {Record<string, FvScoreEntry[]> | null | undefined} nextBlob
 */
export function persistScoreDiffToCanonical(cid, prevBlob, nextBlob) {
  if (!_writesEnabled()) return;
  var prevByKey = _scoreEntriesByKey(prevBlob || {});
  var nextByKey = _scoreEntriesByKey(nextBlob || {});
  // A points assessment stores one value per cell, mirrored onto every tag
  // entry locally. Send it once per cell, not once per tag.
  /** @type {Record<string, boolean>} */
  var pointsCellsSent = {};
  /**
   * @param {string} sid
   * @param {string} aid
   */
  function firstForPointsCell(sid, aid) {
    var a = _assessmentById(cid, aid);
    if (!isPointsScored(a)) return true;
    var cell = sid + ':' + aid;
    if (pointsCellsSent[cell]) return false;
    pointsCellsSent[cell] = true;
    return true;
  }

  Object.keys(nextByKey).forEach(function (/** @type {string} */ key) {
    var next = nextByKey[key];
    var prev = prevByKey[key];
    if (prev && !_scoreEntryRemoteChanged(prev.entry, next.entry)) return;
    if (!firstForPointsCell(next.sid, next.entry.assessmentId)) return;
    _persistScoreToCanonical(
      cid,
      next.sid,
      next.entry.assessmentId,
      /** @type {string} */ (next.entry.tagId),
      next.entry.score,
      next.entry.note || '',
      next.entry.mod,
    );
  });

  Object.keys(prevByKey).forEach(function (/** @type {string} */ key) {
    if (nextByKey[key]) return;
    var prev = prevByKey[key];
    if (!firstForPointsCell(prev.sid, prev.entry.assessmentId)) return;
    // On points and Complete/Incomplete work 0 is a score (Incomplete is
    // 0), so a removed score clears the value instead.
    if (isPointsScored(_assessmentById(cid, prev.entry.assessmentId))) {
      window.upsertCellScore(cid, prev.sid, prev.entry.assessmentId, null);
      return;
    }
    _persistScoreToCanonical(cid, prev.sid, prev.entry.assessmentId, /** @type {string} */ (prev.entry.tagId), 0, '');
  });
}

/* Overall per-cell score — writes to score.value (Phase 3.5 HANDOFF target).
   Used by UI paths that enter a top-level proficiency/points value for a
   (student, assessment) cell, independent of tag/criterion breakdown. */
/**
 * @param {string} cid
 * @param {string} enrollmentId
 * @param {string} assessmentId
 * @param {unknown} value
 */
export const upsertCellScore = function (cid, enrollmentId, assessmentId, value) {
  if (!_isSendableId(enrollmentId) || !_isSendableId(assessmentId)) return Promise.resolve();
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  var v = value === '' || value == null ? null : Number(value);
  return _trackPendingSync(
    _writeRpc('upsert_score', {
      p_enrollment_id: enrollmentId,
      p_assessment_id: assessmentId,
      p_value: v,
    }).then(function (/** @type {B20WriteResult} */ res) {
      if (res.error) _reportScoreWriteFailure('upsert_score', res.error);
      return res;
    }),
  );
};

/* Fill every criterion of a rubric assessment with one level value (§9.6).
   Returns the number of criteria updated. */
/**
 * @param {string} enrollmentId
 * @param {string} assessmentId
 * @param {unknown} value
 */
export const fillRubric = function (enrollmentId, assessmentId, value) {
  if (!_isUuid(enrollmentId) || !_isUuid(assessmentId)) return Promise.resolve();
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  var v = value == null ? null : Number(value);
  return _trackPendingSync(
    _writeRpc('fill_rubric', {
      p_enrollment_id: enrollmentId,
      p_assessment_id: assessmentId,
      p_value: v,
    }).then(function (/** @type {B20WriteResult} */ res) {
      if (res.error) console.warn('fill_rubric failed:', res.error);
      return res;
    }),
  );
};

/* Clear a single cell's score: the server clears score.value and removes
   the RubricScore and TagScore rows. The score row stays while it holds a
   status, an Overall Comment or a Note for the Report
   (migrations/20261103_clear_score_keeps_comment.sql). */
/**
 * @param {string} enrollmentId
 * @param {string} assessmentId
 */
export const clearScore = function (enrollmentId, assessmentId) {
  if (!_isUuid(enrollmentId) || !_isUuid(assessmentId)) return Promise.resolve();
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  return _trackPendingSync(
    _writeRpc('clear_score', {
      p_enrollment_id: enrollmentId,
      p_assessment_id: assessmentId,
    }).then(function (/** @type {B20WriteResult} */ res) {
      if (res.error) console.warn('clear_score failed:', res.error);
      return res;
    }),
  );
};

/* Clear every score this student has in the course — the "remove all of this
   student's grades" action. Returns audit-row count. */
/**
 * @param {string} enrollmentId
 * @param {string} courseId
 */
export const clearRowScores = function (enrollmentId, courseId) {
  if (!_isUuid(enrollmentId) || !_isUuid(courseId)) return Promise.resolve();
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  return _trackPendingSync(
    _writeRpc('clear_row_scores', {
      p_enrollment_id: enrollmentId,
      p_course_id: courseId,
    }).then(function (/** @type {B20WriteResult} */ res) {
      if (res.error) console.warn('clear_row_scores failed:', res.error);
      return res;
    }),
  );
};

/* Clear every student's score on a single assessment — the "reset this column"
   action. Returns audit-row count. */
/**
 * @param {string} assessmentId
 */
export const clearColumnScores = function (assessmentId) {
  if (!_isUuid(assessmentId)) return Promise.resolve();
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  return _trackPendingSync(
    _writeRpc('clear_column_scores', { p_assessment_id: assessmentId }).then(
      function (/** @type {B20WriteResult} */ res) {
        if (res.error) console.warn('clear_column_scores failed:', res.error);
        return res;
      },
    ),
  );
};

/* Status pills (NS / EXC / LATE / null). Uses set_score_status RPC per §9.3. */
/**
 * @param {string} enrollmentId
 * @param {string} assessmentId
 * @param {string | null | undefined} status
 */
export const setCellStatus = function (enrollmentId, assessmentId, status) {
  if (!_isUuid(enrollmentId) || !_isUuid(assessmentId)) return Promise.resolve();
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  return _trackPendingSync(
    _writeRpc('set_score_status', {
      p_enrollment_id: enrollmentId,
      p_assessment_id: assessmentId,
      p_status: status || null,
    }).then(function (/** @type {B20WriteResult} */ res) {
      if (res.error) console.warn('set_score_status failed:', res.error);
      return res;
    }),
  );
};

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _withOwnLine,
  getRubricCriterionOwn,
  _saveRubricCriterionNote,
  _saveRubricCriterionCommentOne,
  _saveRubricCriterionBeyondOne,
  _saveTagCommentOne,
  _saveScoreCommentOne,
  _scoreEntryKey,
  _scoreEntryRemoteChanged,
  _scoreEntriesByKey,
  upsertCellScore,
  fillRubric,
  clearScore,
  clearRowScores,
  clearColumnScores,
  setCellStatus,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _rubricCriterionNoteFor: {
    get: () => _rubricCriterionNoteFor,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_rubricCriterionNoteFor = value),
    configurable: true,
  },
  _rubricCriterionCommentFor: {
    get: () => _rubricCriterionCommentFor,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_rubricCriterionCommentFor = value),
    configurable: true,
  },
  _getRubricCriterionNote: {
    get: () => _getRubricCriterionNote,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_getRubricCriterionNote = value),
    configurable: true,
  },
  getRubricCriterionComment: {
    get: () => getRubricCriterionComment,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getRubricCriterionComment = value),
    configurable: true,
  },
  getRubricCriterionBeyond: {
    get: () => getRubricCriterionBeyond,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getRubricCriterionBeyond = value),
    configurable: true,
  },
  saveRubricCriterionOwn: {
    get: () => saveRubricCriterionOwn,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (saveRubricCriterionOwn = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getTagComment: { get: () => getTagComment, set: value => (getTagComment = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getScoreComment: { get: () => getScoreComment, set: value => (getScoreComment = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getScoreReportNote: { get: () => getScoreReportNote, set: value => (getScoreReportNote = value), configurable: true },
  saveScoreReportNote: {
    get: () => saveScoreReportNote,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (saveScoreReportNote = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  clearScoreEntries: { get: () => clearScoreEntries, set: value => (clearScoreEntries = value), configurable: true },
  persistScoreDiffToCanonical: {
    get: () => persistScoreDiffToCanonical,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (persistScoreDiffToCanonical = value),
    configurable: true,
  },
});
