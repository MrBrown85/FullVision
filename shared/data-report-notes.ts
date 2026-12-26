// @ts-check
/* data-report-notes.js — Report notes: rubric criterion notes, competency comments, overall comment, note for the report. */

import { _keepScores } from './data-write-scores.ts';

/* ── Rubric criterion notes ────────────────────────────────────────────
   Two notes on one criterion of a rubric assessment, printed under that
   row on the rubric handout (teacher/rubric-print.js):
   - the comment ("Work On" on a single-point rubric): rubric_score.comment,
     cached as `critNote`;
   - Went Beyond, single-point rubrics only: rubric_score.beyond, cached as
     `critBeyond`.
   Each is set on every score key the criterion fans out to. */
export var _CRITERION_NOTE_PARAMS: Record<string, string> = { critNote: 'p_comment', critBeyond: 'p_beyond' };
/* The line for one student on pair or group work: rubric_score.own_comment,
   cached as `critOwn`, saved for that student only (never through
   _groupWrite) and kept when the group's grade is copied to them. It is
   sent only when there is one, or when it is being cleared: the server
   keeps its own when the param is left out. */
export var _CRITERION_OWN_PARAM = 'p_own_comment';
export function _withOwnLine(cid: string, sid: string, aid: string, tid: string, params: Record<string, unknown>) {
  var own = _rubricCriterionNoteFor(cid, sid, aid, tid, 'critOwn');
  if (own) params[_CRITERION_OWN_PARAM] = own;
  return params;
}

/* The cached note (`field`) for the criterion holding score key `tid`. */
export function _rubricCriterionNoteFor(cid: string, sid: string, aid: string, tid: string, field: string) {
  var entries = getScores(cid)[sid] || [];
  var entry = entries.find(function (e: FvScoreEntry) {
    return e && e.assessmentId === aid && e.tagId === tid;
  });
  return entry && entry[field] ? entry[field] : '';
}
export function _rubricCriterionCommentFor(cid: string, sid: string, aid: string, tid: string) {
  return _rubricCriterionNoteFor(cid, sid, aid, tid, 'critNote');
}

/* The criterion's note, from whichever of its keys holds one. */
export function _getRubricCriterionNote(
  cid: string,
  sid: string,
  aid: string,
  criterion: { id?: string } | null | undefined,
  field: string,
) {
  var keys = rubricCriterionScoreKeys(criterion);
  for (var i = 0; i < keys.length; i++) {
    var note = _rubricCriterionNoteFor(cid, sid, aid, keys[i], field);
    if (note) return note;
  }
  return '';
}
export function getRubricCriterionComment(
  cid: string,
  sid: string,
  aid: string,
  criterion: { id?: string } | null | undefined,
) {
  return _getRubricCriterionNote(cid, sid, aid, criterion, 'critNote');
}
export function getRubricCriterionBeyond(
  cid: string,
  sid: string,
  aid: string,
  criterion: { id?: string } | null | undefined,
) {
  return _getRubricCriterionNote(cid, sid, aid, criterion, 'critBeyond');
}
export function getRubricCriterionOwn(
  cid: string,
  sid: string,
  aid: string,
  criterion: { id?: string } | null | undefined,
) {
  return _getRubricCriterionNote(cid, sid, aid, criterion, 'critOwn');
}

/* Save (or clear, with '') one note on one criterion. The cache changes at
   once and the server row follows; with no level yet the row holds only
   its notes (rubric_score.value null, migrations/20261027_score_comments.sql).
   The other note goes too, from the cache, as a level change sends both: the
   outbox keeps only the newest write to a criterion, so a Work On sent alone
   was lost behind a Went Beyond saved before it went. With none cached it is
   sent as null, which keeps the server's. */
export function _saveRubricCriterionNote(
  cid: string,
  sid: string,
  aid: string,
  criterionId: string,
  text: unknown,
  field: string,
) {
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
    var entry = scores[sid].find(function (e: FvScoreEntry) {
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
      mod = normalizeScoreMod(level, entry.mod, true);
    }
  });
  if (!changed) return true;
  const only = _keepScores(cid, sid, scores);
  var gradesWere = _gradeBefore(cid, 'scores', sid, aid, cellWas);
  var lsOk = _saveCopy('scores', cid, JSON.stringify(scores), undefined, only);
  _gradeAfter(cid, gradesWere, scores);
  _markLocalWrite('scores', cid, only);
  if (_writesEnabled() && _isSendableId(sid) && _isSendableId(aid) && _isSendableId(criterionId)) {
    var params: Record<string, unknown> = {
      p_enrollment_id: sid,
      p_assessment_id: aid,
      p_criterion_id: criterionId,
      p_value: level || null,
      p_modifier: mod,
    };
    Object.keys(_CRITERION_NOTE_PARAMS).forEach(function (f: string) {
      params[_CRITERION_NOTE_PARAMS[f]] =
        f === field ? note : _getRubricCriterionNote(cid, sid, aid, criterion, f) || null;
    });
    var own = field === 'critOwn' ? note : _getRubricCriterionNote(cid, sid, aid, criterion, 'critOwn');
    if (own || field === 'critOwn') params[_CRITERION_OWN_PARAM] = own;
    _trackPendingSync(
      _writeRpc('upsert_rubric_score', params).then(function (res: B20WriteResult) {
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
export function _saveRubricCriterionCommentOne(
  cid: string,
  sid: string,
  aid: string,
  criterionId: string,
  text: unknown,
) {
  return _saveRubricCriterionNote(cid, sid, aid, criterionId, text, 'critNote');
}
export function _saveRubricCriterionBeyondOne(
  cid: string,
  sid: string,
  aid: string,
  criterionId: string,
  text: unknown,
) {
  return _saveRubricCriterionNote(cid, sid, aid, criterionId, text, 'critBeyond');
}
/* The line for one student under a group's criterion comment: theirs
   alone, so it is not a group write. */
export function saveRubricCriterionOwn(cid: string, sid: string, aid: string, criterionId: string, text: unknown) {
  return _saveRubricCriterionNote(cid, sid, aid, criterionId, text, 'critOwn');
}

/* ── Competency comments ───────────────────────────────────────────────
   Feedback on one competency of work scored by competency levels (no
   rubric). It lives on tag_score.comment and, in the cache, as `critNote`
   on that competency's score entry, like a criterion's comment. */
export function getTagComment(cid: string, sid: string, aid: string, tagId: string) {
  return _rubricCriterionCommentFor(cid, sid, aid, tagId);
}

/* Save (or clear, with '') a competency's comment. With no level yet the
   server row holds only the comment (tag_score.value null). */
export function _saveTagCommentOne(cid: string, sid: string, aid: string, tagId: string, text: unknown) {
  var assessment = _assessmentById(cid, aid);
  var note = (text == null ? '' : String(text)).trim();
  var scores = getScores(cid);
  if (!scores[sid]) scores[sid] = [];
  var cellWas = _cellEntries(scores, sid, aid);
  var entry = scores[sid].find(function (e: FvScoreEntry) {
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
  const only = _keepScores(cid, sid, scores);
  var gradesWere = _gradeBefore(cid, 'scores', sid, aid, cellWas);
  var lsOk = _saveCopy('scores', cid, JSON.stringify(scores), undefined, only);
  _gradeAfter(cid, gradesWere, scores);
  _markLocalWrite('scores', cid, only);
  if (_writesEnabled() && _isSendableId(sid) && _isSendableId(aid) && _isSendableId(tagId)) {
    _trackPendingSync(
      _writeRpc('upsert_tag_score', {
        p_enrollment_id: sid,
        p_assessment_id: aid,
        p_tag_id: tagId,
        p_value: level || null,
        p_modifier: level ? normalizeScoreMod(level, entry.mod) : 0,
        p_comment: note,
      }).then(function (res: B20WriteResult) {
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
export function getScoreComment(cid: string, sid: string, aid: string) {
  var entry = (getScores(cid)[sid] || []).find(function (e: FvScoreEntry) {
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
export function _saveScoreCommentOne(cid: string, sid: string, aid: string, text: unknown) {
  var note = (text == null ? '' : String(text)).trim();
  var scores = getScores(cid);
  var cellWas = _cellEntries(scores, sid, aid);
  var entries = (scores[sid] || []).filter(function (e: FvScoreEntry) {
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
  entries.forEach(function (e: FvScoreEntry) {
    e.note = note;
  });
  const only = _keepScores(cid, sid, scores);
  var gradesWere = _gradeBefore(cid, 'scores', sid, aid, cellWas);
  var lsOk = _saveCopy('scores', cid, JSON.stringify(scores), undefined, only);
  _gradeAfter(cid, gradesWere, scores);
  _markLocalWrite('scores', cid, only);
  if (_writesEnabled() && _isSendableId(sid) && _isSendableId(aid)) {
    _trackPendingSync(
      _writeRpc('save_score_comment', {
        p_enrollment_id: sid,
        p_assessment_id: aid,
        p_comment: note,
      }).then(function (res: B20WriteResult) {
        if (res.error) _reportScoreWriteFailure('save_score_comment', res.error);
      }),
    );
    entries.forEach(function (e: FvScoreEntry) {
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

export function getScoreReportNote(cid: string, sid: string, aid: string) {
  var entry = (getScores(cid)[sid] || []).find(function (e: FvScoreEntry) {
    return e && e.assessmentId === aid && e.reportNote;
  });
  return entry ? String(entry.reportNote) : '';
}

/* Change (or clear, with '') the note on work the student has a score
   entry for. With no entry there is nothing to write it on. */
export function saveScoreReportNote(cid: string, sid: string, aid: string, text: unknown) {
  var note = (text == null ? '' : String(text)).replace(/\s+/g, ' ').trim().slice(0, REPORT_NOTE_MAX).trim();
  var scores = getScores(cid);
  var entries = (scores[sid] || []).filter(function (e: FvScoreEntry) {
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
  entries.forEach(function (e: FvScoreEntry) {
    if (note) e.reportNote = note;
    else delete e.reportNote;
  });
  const only = _keepScores(cid, sid, scores);
  delete _returnedSets[cid];
  var lsOk = _saveCopy('scores', cid, JSON.stringify(scores), undefined, only);
  _markLocalWrite('scores', cid, only);
  if (_writesEnabled() && _isSendableId(sid) && _isSendableId(aid)) {
    _trackPendingSync(
      _writeRpc('save_score_report_note', {
        p_enrollment_id: sid,
        p_assessment_id: aid,
        p_note: note || null,
      }).then(function (res: B20WriteResult) {
        if (res.error) _reportScoreWriteFailure('save_score_report_note', res.error);
      }),
    );
    entries.forEach(function (e: FvScoreEntry) {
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
export function clearScoreEntries(
  cid: string,
  scores: Record<string, FvScoreEntry[]>,
  sid: string,
  assessment: FvAssessment,
  keys: (string | undefined)[],
) {
  var aid = assessment.id;
  var note = getScoreComment(cid, sid, aid);
  var reportNote = getScoreReportNote(cid, sid, aid);
  scores[sid] = (scores[sid] || []).filter(function (e: FvScoreEntry) {
    return !(e && e.assessmentId === aid && keys.indexOf(e.tagId) >= 0);
  });
  var left = scores[sid].some(function (e: FvScoreEntry) {
    return e && e.assessmentId === aid;
  });
  if ((note || reportNote) && !left) {
    var entry: FvScoreEntry = {
      id: sid + ':' + aid + ':' + keys[0],
      assessmentId: aid,
      tagId: keys[0] as string,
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

export function _scoreEntryKey(sid: string, entry: FvScoreEntry | null | undefined) {
  if (!sid || !entry || !entry.assessmentId) return null;
  return [sid, entry.assessmentId, entry.tagId || ''].join(':');
}

export function _scoreEntryRemoteChanged(a: FvScoreEntry | null | undefined, b: FvScoreEntry | null | undefined) {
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

export function _scoreEntriesByKey(blob: Record<string, FvScoreEntry[]>) {
  var out: Record<string, { sid: string; entry: FvScoreEntry & { assessmentId: string } }> = {};
  Object.keys(blob || {}).forEach(function (sid: string) {
    (blob[sid] || []).forEach(function (entry: FvScoreEntry) {
      var key = _scoreEntryKey(sid, entry);
      if (key) out[key] = { sid: sid, entry: entry as FvScoreEntry & { assessmentId: string } };
    });
  });
  return out;
}

export function persistScoreDiffToCanonical(
  cid: string,
  prevBlob: Record<string, FvScoreEntry[]> | null | undefined,
  nextBlob: Record<string, FvScoreEntry[]> | null | undefined,
) {
  if (!_writesEnabled()) return;
  var prevByKey = _scoreEntriesByKey(prevBlob || {});
  var nextByKey = _scoreEntriesByKey(nextBlob || {});
  // A points assessment stores one value per cell, mirrored onto every tag
  // entry locally. Send it once per cell, not once per tag.
  var pointsCellsSent: Record<string, boolean> = {};
  function firstForPointsCell(sid: string, aid: string) {
    var a = _assessmentById(cid, aid);
    if (!isPointsScored(a)) return true;
    var cell = sid + ':' + aid;
    if (pointsCellsSent[cell]) return false;
    pointsCellsSent[cell] = true;
    return true;
  }

  Object.keys(nextByKey).forEach(function (key: string) {
    const { sid, entry } = nextByKey[key];
    const aid = entry.assessmentId;
    const was = prevByKey[key]?.entry;
    // A comment keeps the entry when the score goes. On points and Complete/Incomplete work no score is not a 0.
    const changed = isPointsScored(_assessmentById(cid, aid)) && (was?.score == null) !== (entry.score == null);
    if (was && !changed && !_scoreEntryRemoteChanged(was, entry)) return;
    if (!firstForPointsCell(sid, aid)) return;
    if (changed && entry.score == null) window.upsertCellScore(cid, sid, aid, null);
    _persistScoreToCanonical(cid, sid, aid, entry.tagId as string, entry.score, entry.note || '', entry.mod);
  });

  Object.keys(prevByKey).forEach(function (key: string) {
    if (nextByKey[key]) return;
    var prev = prevByKey[key];
    if (!firstForPointsCell(prev.sid, prev.entry.assessmentId)) return;
    // On points and Complete/Incomplete work 0 is a score (Incomplete is
    // 0), so a removed score clears the value instead.
    if (isPointsScored(_assessmentById(cid, prev.entry.assessmentId))) {
      window.upsertCellScore(cid, prev.sid, prev.entry.assessmentId, null);
      return;
    }
    _persistScoreToCanonical(cid, prev.sid, prev.entry.assessmentId, prev.entry.tagId as string, 0, '');
  });
}

/* Overall per-cell score — writes to score.value (Phase 3.5 HANDOFF target).
   Used by UI paths that enter a top-level proficiency/points value for a
   (student, assessment) cell, independent of tag/criterion breakdown. */
export const upsertCellScore = function (cid: string, enrollmentId: string, assessmentId: string, value: unknown) {
  if (!_isSendableId(enrollmentId) || !_isSendableId(assessmentId)) return Promise.resolve();
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  var v = value === '' || value == null ? null : Number(value);
  return _trackPendingSync(
    _writeRpc('upsert_score', {
      p_enrollment_id: enrollmentId,
      p_assessment_id: assessmentId,
      p_value: v,
    }).then(function (res: B20WriteResult) {
      if (res.error) _reportScoreWriteFailure('upsert_score', res.error);
      return res;
    }),
  );
};

/* Fill every criterion of a rubric assessment with one level value (§9.6).
   Returns the number of criteria updated. */
export const fillRubric = function (enrollmentId: string, assessmentId: string, value: unknown) {
  if (!_isUuid(enrollmentId) || !_isUuid(assessmentId)) return Promise.resolve();
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  var v = value == null ? null : Number(value);
  return _trackPendingSync(
    _writeRpc('fill_rubric', {
      p_enrollment_id: enrollmentId,
      p_assessment_id: assessmentId,
      p_value: v,
    }).then(function (res: B20WriteResult) {
      if (res.error) console.warn('fill_rubric failed:', res.error);
      return res;
    }),
  );
};

/* Clear a single cell's score: the server clears score.value and removes
   the RubricScore and TagScore rows. The score row stays while it holds a
   status, an Overall Comment or a Note for the Report
   (migrations/20261103_clear_score_keeps_comment.sql). */
export const clearScore = function (enrollmentId: string, assessmentId: string) {
  if (!_isUuid(enrollmentId) || !_isUuid(assessmentId)) return Promise.resolve();
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  return _trackPendingSync(
    _writeRpc('clear_score', {
      p_enrollment_id: enrollmentId,
      p_assessment_id: assessmentId,
    }).then(function (res: B20WriteResult) {
      if (res.error) console.warn('clear_score failed:', res.error);
      return res;
    }),
  );
};

/* Clear every score this student has in the course — the "remove all of this
   student's grades" action. Returns audit-row count. */
export const clearRowScores = function (enrollmentId: string, courseId: string) {
  if (!_isUuid(enrollmentId) || !_isUuid(courseId)) return Promise.resolve();
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  return _trackPendingSync(
    _writeRpc('clear_row_scores', {
      p_enrollment_id: enrollmentId,
      p_course_id: courseId,
    }).then(function (res: B20WriteResult) {
      if (res.error) console.warn('clear_row_scores failed:', res.error);
      return res;
    }),
  );
};

/* Clear every student's score on a single assessment — the "reset this column"
   action. Returns audit-row count. */
export const clearColumnScores = function (assessmentId: string) {
  if (!_isUuid(assessmentId)) return Promise.resolve();
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  return _trackPendingSync(
    _writeRpc('clear_column_scores', { p_assessment_id: assessmentId }).then(function (res: B20WriteResult) {
      if (res.error) console.warn('clear_column_scores failed:', res.error);
      return res;
    }),
  );
};

/* Status pills (NS / EXC / LATE / null). Uses set_score_status RPC per §9.3. */
export const setCellStatus = function (enrollmentId: string, assessmentId: string, status: string | null | undefined) {
  if (!_isUuid(enrollmentId) || !_isUuid(assessmentId)) return Promise.resolve();
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  return _trackPendingSync(
    _writeRpc('set_score_status', {
      p_enrollment_id: enrollmentId,
      p_assessment_id: assessmentId,
      p_status: status || null,
    }).then(function (res: B20WriteResult) {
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
