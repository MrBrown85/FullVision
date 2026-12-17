// @ts-check
/* data-server-rows.js — The server's rows (S0-W1). Moved from shared/data.js
   on 2026-12-03 with scripts/split/cut.mjs, as text, unchanged. A plain script: it
   loads right before data.js on every page that loads that. */
/* ── The server's rows (S0-W1) ─────────────────────────────────────────── */

/* The server's list as this device keeps rows: each row with its nulls left
   out and its fields in the order the rule writes them, each kept copy in
   its one written form (the server leaves a copy's null fields out too;
   GradeState.copyOf puts them back). */
import { ClassCopies } from './class-copies.js';
import {
  _gradeStateFailed,
  _gradesKept,
  _loadGradeReturns,
  _saveGradeReturns,
  _serverKeepsRows,
} from './data-draft-returned.js';
import { _hasLegacyRubricKeys, _migrateRubricScoreKeys, _rubricLegacyKeyIndex } from './data-shape-upgrades.js';
import { _modAndOwnTotal } from './score-own-total.js';

/** @param {B20GradeRows} list */
export function _serverGradeRows(list) {
  /** @type {B20GradeRows} */
  var out = {};
  Object.keys(_plainObject(list) ? list : {}).forEach(function (aid) {
    /** @type {Record<string, B20GradeRow>} */
    var of = {};
    Object.keys(_plainObject(list[aid]) ? list[aid] : {}).forEach(function (sid) {
      var r = list[aid][sid];
      if (!_plainObject(r)) return;
      /** @type {B20GradeRow} */
      var row = { is_draft: r.is_draft === true };
      if (r.returned_at != null) row.returned_at = r.returned_at;
      ['returned_copy', 'previous_copy'].forEach(function (f) {
        var copy = GradeState.copyOf(r[f]);
        if (copy) row[f] = copy;
      });
      ['updated_at', 'seen_at'].forEach(f => r[f] != null && (row[f] = r[f]));
      // Batch E, E3: the Note for the Report the returned grade went out with, while a regrade is open.
      if (typeof r.held_note_at === 'string') {
        row.held_note_at = r.held_note_at;
        if (typeof r.held_note === 'string' && r.held_note) row.held_note = r.held_note;
      }
      if (typeof r.taken_back_at === 'string') row.taken_back_at = r.taken_back_at; // 2026121701
      of[sid] = row;
    });
    if (Object.keys(of).length) out[aid] = of;
  });
  return out;
}
/* What a teacher's screen can show of a class's rows, as one string: the
   same for two sets that would draw the same, whatever order their work,
   students and fields are in. The times are days, since a Return made here
   is timed by this device's clock and the server's own time for it is a
   moment later. When a student opened a piece is on no teacher's screen. */
/** @param {B20GradeRows | null | undefined} rows */
export function _gradeRowsLook(rows) {
  /** @param {string | null | undefined} iso */
  var day = function (iso) {
    return iso ? _localDayOf(iso) : null;
  };
  /** @param {unknown} c */
  var copy = function (c) {
    return c ? JSON.stringify(GradeState.copyOf(c)) : null;
  };
  rows = rows || {};
  return JSON.stringify(
    Object.keys(rows)
      .sort()
      .map(function (aid) {
        var of = rows[aid] || {};
        return [
          aid,
          Object.keys(of)
            .sort()
            .map(function (sid) {
              var r = of[sid] || {};
              return [
                sid,
                r.taken_back_at ? 'taken back' : !!r.is_draft,
                day(r.returned_at),
                copy(r.returned_copy),
                copy(r.previous_copy),
                day(r.updated_at),
                // Batch E, E3: a report prints the held note while it counts.
                GradeState.heldNote(r).held ? GradeState.heldNote(r).note : null,
              ];
            }),
        ];
      }),
  );
}
// How many changes this device has made to what a class's rows follow.
/** @param {string} cid */
export function _gradeWritesSeen(cid) {
  return ['scores', 'rubricChecks', 'gradeReturns', 'courseConfigs', 'assessments']
    .map(function (field) {
      return _localWriteCount(cid, field);
    })
    .join(':');
}
/* Read a class's rows from the server and keep them. Answers { error }
   when the read failed, { skipped: true } when this device changed a grade,
   a setting or a piece of work while it was out, or still has a change to
   send (the rows read are from before it: they are left out, and the caller
   reads again), else { changed } saying whether a screen would look
   different. Only ever called for a class the server keeps rows for. */
/** @param {string} cid */
export async function _fetchGradeReturns(cid) {
  var seen = _gradeWritesSeen(cid);
  var res;
  try {
    res = await _callRpcWithAuthGuard(
      'list_course_grade_returns',
      { p_course_id: cid },
      { suppressSessionExpiredModal: true },
    );
  } catch (e) {
    res = { error: e };
  }
  if (!res || res.error) return { error: (res && res.error) || { message: 'no answer' } };
  // The server always answers with an object, an empty one for no rows.
  var list = _rpcObject(res.data);
  if (!list) return { error: { message: 'list_course_grade_returns sent no rows' } };
  if (!_serverKeepsRows(cid)) return { skipped: true };
  if (_gradeWritesSeen(cid) !== seen || _hasUnsentWrites()) return { skipped: true };
  var was = _gradeRowsLook(getGradeReturns(cid));
  var wasLoaded = /** @type {AnyMap} */ (_gradeReturnsLoadedFor)[cid] === true;
  _loadGradeReturns(cid, _serverGradeRows(list));
  delete (/** @type {AnyMap} */ (_gradeReturnsStale)[cid]);
  var first = !(/** @type {AnyMap} */ (_gradeReturnsReadThisSession)[cid]);
  /** @type {AnyMap} */ (_gradeReturnsReadThisSession)[cid] = true;
  return { changed: !wasLoaded || was !== _gradeRowsLook(getGradeReturns(cid)), first: first };
}
/* The class has just been read from the server (_doInitData): read its
   rows too. `fresh` is false when the server answered that the class has
   not changed: its rows are then read only if this session has not read
   them yet. A failed read is a failed load: the saved copy stays, the sync
   dot says so and the load is tried again; it answers false then. Rows
   left out because of a change made here have the refresh run again
   (_refreshMustSkip's way). */
/**
 * @param {string} cid
 * @param {boolean} [fresh]
 */
export async function _loadServerGradeReturns(cid, fresh) {
  if (!_serverKeepsRows(cid)) return;
  _loadServerStudentWork(cid);
  _loadServerFeedback(cid);
  if (
    !fresh &&
    /** @type {AnyMap} */ (_gradeReturnsLoadedFor)[cid] === true &&
    !(/** @type {AnyMap} */ (_gradeReturnsStale)[cid])
  )
    return;
  var got = await _fetchGradeReturns(cid);
  if (got.error) {
    _courseLoadFailed(cid, got.error);
    return false;
  }
  var st = _refreshState[cid];
  if (got.skipped) {
    if (st && st.snapshot) st.skipped = true;
    else _refreshGradeReturnsSoon(cid);
  } else if (got.changed && (!fresh || got.first)) {
    // An unchanged class is not redrawn by the load; its rows just changed.
    // And the first time a class's rows are in this session, every page
    // that waited for them (ReportScores.ready) is drawn.
    _invalidateAndRerender();
  }
}

/** @param {string} cid */
export function _refreshGradeReturnsSoon(cid) {
  if (!_serverKeepsRows(cid)) return Promise.resolve();
  var st = /** @type {AnyMap} */ (_gradeReturnsRefresh)[cid] || (_gradeReturnsRefresh[cid] = {}); // data.js declares the map as {}; its writer needs its type there
  st.again = true;
  if (!st.running) {
    st.running = (async function () {
      try {
        while (st.again) {
          await _waitForQuietCourse(cid);
          // Everything asked for up to here is answered by this one read.
          st.again = false;
          if (!_serverKeepsRows(cid)) return;
          var got = await _fetchGradeReturns(cid);
          if (got.error) {
            /** @type {AnyMap} */ (_gradeReturnsStale)[cid] = true;
            _courseLoadFailed(cid, got.error);
          } else if (got.skipped && _serverKeepsRows(cid)) st.again = true;
          else if (got.changed) _invalidateAndRerender();
        }
      } catch (e) {
        _gradeStateFailed('reading which grades are returned', e);
      } finally {
        st.running = null;
      }
    })();
  }
  return st.running;
}
/* The class's scores were just replaced by a load from the server (a
   refresh, or a full download after a saved copy was refused as an older
   shape). The rows this device holds are from before that load, so they
   are not "loaded" again until _loadGradeReturns runs for it: a class that
   holds grades fails closed in between rather than read old rows against
   new scores. The rows themselves are left where they are. A class kept on
   this device only is never loaded from a server, and keeps its rows. */
/** @param {string} cid */
export function _gradeScoresLoaded(cid) {
  delete (/** @type {AnyMap} */ (_gradeReturnsLoadedFor)[cid]);
  delete (/** @type {AnyMap} */ (_returnedSets)[cid]);
}
/* True when the class's rows are known. A class kept on this device only
   (Demo Mode) keeps them in localStorage, which is always there to read:
   no key means no rows. A signed-in class's rows are known only once
   _loadGradeReturns has run for it: a row saved or read on this device
   before that says nothing about the drafts it has not heard of. */
/** @param {string} cid */
export function _gradeReturnsLoaded(cid) {
  return !_writesEnabled() || /** @type {AnyMap} */ (_gradeReturnsLoadedFor)[cid] === true;
}

/* One student's grade on one assessment, from their score entries and ticks, in the parts of a copy
   (GradeState.copyOf tidies it). Points and Complete/Incomplete work keeps one score; out_of is points only. */
/**
 * @param {FvAssessment} a
 * @param {FvScoreEntry[] | null | undefined} entries
 * @param {any[] | null | undefined} [checks]
 */
export function _gradeOf(a, entries, checks) {
  /** @type {{ value: number | null, out_of?: number, modifier: number, comment: string | null, tags: Record<string, any>, criteria: Record<string, any>, checks: any[] }} */
  var grade = { value: null, modifier: 0, comment: null, tags: {}, criteria: {}, checks: checks || [] };
  var points = isPointsScored(a);
  var onRubric = !points && !!(a.rubricId || a.rubric_id);
  (entries || []).forEach(function (e) {
    if (e.note && !grade.comment) grade.comment = String(e.note);
    var level = Number(e.score) > 0 ? Number(e.score) : null;
    /** @type {B20GradePart} */
    var part = {
      value: level,
      modifier: level ? /** @type {number} */ (/** @type {unknown} */ (e.mod)) || 0 : 0, // mod holds a number; FvScoreEntry says string
      comment: e.critNote || null,
    };
    if (points) {
      if (grade.value == null && e.score != null && /** @type {unknown} */ (e.score) !== '')
        grade.value = Number(e.score);
      if (grade.out_of == null && Number(e.outOf) > 0 && a.scoreMode === 'points') grade.out_of = Number(e.outOf);
    } else if (isUnlinkedTag(/** @type {string} */ (e.tagId))) {
      grade.value = part.value;
      grade.modifier = part.modifier;
    } else if (onRubric) {
      part.beyond = e.critBeyond || null;
      // The server's copy has `own` only when there is one (_grade_copy_entry).
      if (e.critOwn) part.own = String(e.critOwn);
      grade.criteria[/** @type {string} */ (e.tagId)] = part;
    } else grade.tags[/** @type {string} */ (e.tagId)] = part;
  });
  return grade;
}

/* One cell's score entries, each copied, as they are now: what a one-cell
   writer takes before it changes them. Never throws. */
/**
 * @param {Record<string, FvScoreEntry[]> | null | undefined} scores
 * @param {string} sid
 * @param {string} aid
 */
export function _cellEntries(scores, sid, aid) {
  var list = scores && Array.isArray(scores[sid]) ? scores[sid] : [];
  return list
    .filter(function (e) {
      return e && aid && e.assessmentId === aid;
    })
    .map(function (e) {
      return Object.assign({}, e);
    });
}
// One cell as _gradeCells gives it, from those entries: null when it has no entry and no ticks.
/**
 * @param {FvScoreEntry[]} entries
 * @param {Record<string, string[]> | null | undefined} checks
 * @param {string} sid
 * @param {string} aid
 */
export function _gradeCell(entries, checks, sid, aid) {
  var ticks = (checks || {})[sid + ':' + aid];
  if (!entries.length && !Array.isArray(ticks)) return null;
  return { entries: entries, checks: Array.isArray(ticks) ? ticks : [] };
}
/* True when the saved copy of a class's scores, read back, would be what
   this tab's memory held before the write in hand. It is, letter for
   letter, the text this tab last read or wrote; memory has not changed
   since but through a writer that saved it (_scoresApart); and memory holds
   no rubric score under a competency, which a read of the saved copy would
   move under its criterion (_migrateRubricScoreKeys) and memory, checked
   once, would not. Another tab's write, a cleared or purged copy and a
   failed write all answer false. */
/** @param {string} cid */
export function _savedScoresAreMine(cid) {
  var key = ClassCopies.key('scores', cid);
  try {
    if (_scoresApart[key] || typeof _keptText[key] !== 'string') return false;
    if (_hasLegacyRubricKeys(_cache.scores[cid] || {}, _rubricLegacyKeyIndex(cid).legacyTags)) return false;
    return ClassCopies.get('scores', cid) === _keptText[key];
  } catch (e) {
    return false;
  }
}

// Every cell of a class: { aid: { sid: { entries, checks } } }.
/**
 * @param {Record<string, FvScoreEntry[]>} scores
 * @param {Record<string, string[]>} checks
 */
export function _gradeCells(scores, checks) {
  /** @type {Record<string, Record<string, B20GradeCell>>} */
  var cells = {};
  /**
   * @param {string} aid
   * @param {string} sid
   */
  var cell = function (aid, sid) {
    var of = cells[aid] || (cells[aid] = {});
    return of[sid] || (of[sid] = { entries: [], checks: [] });
  };
  Object.keys(scores || {}).forEach(function (sid) {
    (Array.isArray(scores[sid]) ? scores[sid] : []).forEach(function (e) {
      if (e && e.assessmentId) cell(e.assessmentId, sid).entries.push(e);
    });
  });
  Object.keys(checks || {}).forEach(function (key) {
    var i = key.indexOf(':');
    if (i > 0 && Array.isArray(checks[key])) cell(key.slice(i + 1), key.slice(0, i)).checks = checks[key];
  });
  return cells;
}

/* A score writer, before it saves the class's scores or ticks (`field`):
   the grades as they were, from the saved copy. null when no rows are kept
   for the class, which is all the switch-off path does. Never throws.
   A one-cell score writer also passes its cell and that cell's entries as
   they were before it changed them (`entries`, from _cellEntries). While
   the saved copy is this tab's own (_savedScoresAreMine) every other cell
   in it is the cell in memory, so only that cell can have changed: the
   saved copy is not read, and _gradeRule looks at that cell alone. The
   rows that follow are the ones the whole-class comparison gives. */
/**
 * @param {string} cid
 * @param {string} field
 * @param {string} [sid]
 * @param {string} [aid]
 * @param {FvScoreEntry[]} [entries]
 * @returns {B20GradeBefore | null}
 */
export function _gradeBefore(cid, field, sid, aid, entries) {
  try {
    if (!_gradesKept(cid) || _movingClass) return null;
    if (field !== 'scores') return { checks: _readCopy('rubric-checks', cid, {}) };
    if (entries && _savedScoresAreMine(cid))
      return { cells: [{ sid: /** @type {string} */ (sid), aid: /** @type {string} */ (aid), entries: entries }] };
    return { scores: _migrateRubricScoreKeys(cid, _readCopy('scores', cid, {})) };
  } catch (e) {
    _gradeStateFailed('reading the grades before a save', e);
    return null;
  }
}
/* The same writer, once its save is done: `was` is what _gradeBefore gave,
   `next` the scores or ticks just saved. Never throws. */
/**
 * @param {string} cid
 * @param {B20GradeBefore | null} was
 * @param {Record<string, any> | null | undefined} next
 */
export function _gradeAfter(cid, was, next) {
  delete (/** @type {AnyMap} */ (_returnedSets)[cid]);
  if (!was) return;
  try {
    _gradeRule(cid, was, next || {});
  } catch (e) {
    _gradeStateFailed('keeping which grades are returned', e);
  }
}
/**
 * @param {string} cid
 * @param {B20GradeBefore} was
 * @param {Record<string, any>} next
 */
export function _gradeRule(cid, was, next) {
  var klass = getReturnSettings(cid);
  var scores = was.scores || was.cells ? next : getScores(cid);
  var checks = was.checks ? next : getRubricChecks(cid);
  // Both are empty only when was.cells is set, and they are read only in the branch where it is not.
  var now = /** @type {Record<string, any>} */ (was.cells ? null : _gradeCells(scores, checks));
  var before = /** @type {Record<string, any>} */ (
    was.cells ? null : _gradeCells(was.scores || scores, was.checks || checks)
  );
  var rows = getGradeReturns(cid);
  var out = Object.assign({}, rows);
  var at = new Date().toISOString();
  var changed = false;
  var quizzes = /** @type {Record<string, any>} */ ({}); // aid → each student's quiz part (_quizPart), read once
  // One cell of work `a`: `b` is the cell as it was, `n` as it is now.
  /**
   * @param {FvAssessment} a
   * @param {string} aid
   * @param {string} sid
   * @param {B20GradeCell | null | undefined} b
   * @param {B20GradeCell | null | undefined} n
   */
  var cell = function (a, aid, sid, b, n) {
    var quiz = _quizPart(quizzes, cid, aid, sid, (out[aid] || {})[sid]);
    var copyWas = b ? Object.assign(_gradeOf(a, b.entries, b.checks), quiz) : null;
    var copyNow = n ? Object.assign(_gradeOf(a, n.entries, n.checks), quiz) : null;
    if (GradeState.sameCopy(copyWas, copyNow)) return;
    var kept = GradeState.afterWrite(klass, (out[aid] || {})[sid] || null, copyWas, copyNow, at);
    out[aid] = Object.assign({}, out[aid]);
    if (kept) out[aid][sid] = kept;
    else delete out[aid][sid];
    if (!Object.keys(out[aid]).length) delete out[aid];
    changed = true;
  };
  // A DIBELS benchmark is a reading record, not a grade that is returned:
  // nothing saved on it, its Overall Comment included, makes or changes a row.
  /** @param {string} aid */
  var graded = function (aid) {
    var a = _assessmentById(cid, aid);
    return a && !isDibelsScored(a) ? a : null;
  };
  if (was.cells) {
    // A one-cell writer whose saved copy was this tab's own (_gradeBefore).
    was.cells.forEach(function (c) {
      var a = graded(c.aid);
      if (!a) return;
      var b = _gradeCell(c.entries, checks, c.sid, c.aid);
      cell(a, c.aid, c.sid, b, _gradeCell(_cellEntries(scores, c.sid, c.aid), checks, c.sid, c.aid));
    });
  } else {
    Object.keys(Object.assign({}, before, now)).forEach(function (aid) {
      var a = graded(aid);
      if (!a) return;
      Object.keys(Object.assign({}, before[aid], now[aid])).forEach(function (sid) {
        cell(a, aid, sid, (before[aid] || {})[sid], (now[aid] || {})[sid]);
      });
    });
  }
  if (changed) {
    _saveGradeReturns(cid, out);
    // The server's triggers keep the same rows as the writes land; read them then.
    _refreshGradeReturnsSoon(cid);
  }
}
/* Return: `studentIds` (one id or a list) are given their grade on `aid`.
   Only drafts are returned; the rest are skipped. A class that does not
   hold grades has none to return. Answers as the server's return will:
   { returned, enrollment_ids, returned_at }. If the rule fails, the failure
   is reported and the answer is that nothing was returned. `withMarks`
   (returnWork's, for a signed-in class) sends each student's Return as
   return_work, which gives the marks on their pages too, in place of
   return_grades. */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string | string[]} studentIds
 * @param {boolean} [withMarks]
 */
export function returnGrades(cid, aid, studentIds, withMarks) {
  var nothing = { returned: 0, enrollment_ids: [], returned_at: null };
  try {
    return _returnGrades(cid, aid, studentIds, withMarks === true) || nothing;
  } catch (e) {
    // Like the other hooks: reported, never thrown at a screen. Nothing was returned.
    _gradeStateFailed('returning grades', e);
    return nothing;
  }
}
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string | string[]} studentIds
 * @param {boolean} withMarks
 */
export function _returnGrades(cid, aid, studentIds, withMarks) {
  var ids = Array.isArray(studentIds) ? studentIds : studentIds ? [studentIds] : [];
  /** @type {string[]} */
  var done = [];
  var at = new Date().toISOString();
  var a = _assessmentById(cid, aid);
  var klass = getReturnSettings(cid);
  if (a && !isDibelsScored(a) && klass.student_page && GradeState.holds(klass)) {
    var rows = getGradeReturns(cid);
    var of = Object.assign({}, rows[aid]);
    var cells = _gradeCells(getScores(cid), getRubricChecks(cid))[aid] || {};
    ids.forEach(function (sid) {
      var row = of[sid];
      if (!GradeState.waits(row) || done.indexOf(sid) >= 0) return;
      var kept = GradeState.afterReturn(
        row,
        cells[sid] ? _gradeOf(a, cells[sid].entries, cells[sid].checks) : null,
        at,
      );
      if (kept) of[sid] = kept;
      else delete of[sid];
      done.push(sid);
    });
    if (done.length) {
      var out = Object.assign({}, rows);
      if (Object.keys(of).length) out[aid] = of;
      else delete out[aid];
      _saveGradeReturns(cid, out);
      _sendReturns(cid, aid, done, rows[aid] || {}, of, withMarks);
    }
  }
  return { returned: done.length, enrollment_ids: done, returned_at: done.length ? at : null };
}
/* A signed-in teacher's Return, sent to the server: return_grades, one
   call for each student returned on this device. One student to a call so
   the outbox files it under that cell (cell:<student>:<assessment>,
   shared/offline-queue.js): it goes after the score writes already queued
   for the cell, a later save to the cell goes after it, and it is never
   merged away with one. Each call carries its own idempotency key, so a
   retry returns nothing twice. An id made on this device waits in the
   outbox for its server id, as any write does; one the server will never
   know is not sent.
   The device has already returned them (`now` holds each row as it is now,
   `was` as it was). Nothing waits on the answer: a call the outbox has no
   room for puts the row back, and one the server refuses is put right by
   the next read of the rows. Either shows on the sync dot only. */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string[]} sids
 * @param {Record<string, B20GradeRow>} was
 * @param {Record<string, B20GradeRow>} now
 * @param {boolean} [withMarks]
 */
export function _sendReturns(cid, aid, sids, was, now, withMarks) {
  if (!_writesEnabled() || !_isSendableId(aid)) return;
  var endpoint = withMarks ? 'return_work' : 'return_grades'; // named in the calls below, as the drift check reads them
  sids.forEach(function (sid) {
    if (!_isSendableId(sid)) return;
    if (was[sid])
      /** @type {AnyMap} */ (_returnedHere)[cid + ':' + aid + ':' + sid] = { was: was[sid], now: now[sid] || null };
    var body = { p_assessment_id: aid, p_enrollment_ids: [sid], p_idempotency_key: _newEntryId() };
    var sent = withMarks ? _writeRpc('return_work', body) : _writeRpc('return_grades', body);
    // No room in the outbox: nothing was sent, so the grade is still a draft.
    if (sent && sent.refused) {
      _unreturn(cid, aid, sid);
      _convergeOnServer(cid);
    }
    _trackPendingSync(
      Promise.resolve(sent).then(function (res) {
        if (res && res.error && !res.error.refused && !res.error.handledSessionExpired) {
          console.warn(endpoint + ' failed:', res.error);
        }
        // A refusal by the server is put right from the outbox's own event
        // (_onReturnWriteRefused), which also runs after a reload.
        if (!(res && res.error)) delete (/** @type {AnyMap} */ (_returnedHere)[cid + ':' + aid + ':' + sid]);
        _refreshGradeReturnsSoon(cid);
      }),
    );
  });
}

/* A Return was not made (the outbox had no room, or the server refused
   it): the row goes back to the draft it was, unless something has changed
   it since. With no record of the Return (a reload came between) the row is
   left for the read of the server's rows to put right. */
/**
 * @param {string | null} cid
 * @param {string} aid
 * @param {string} sid
 * @returns {boolean | undefined}
 */
export function _unreturn(cid, aid, sid) {
  try {
    var key = cid + ':' + aid + ':' + sid;
    var made = /** @type {AnyMap} */ (_returnedHere)[key];
    delete (/** @type {AnyMap} */ (_returnedHere)[key]);
    if (!made) return;
    var rows = getGradeReturns(cid);
    var at = (rows[aid] || {})[sid] || null;
    if (JSON.stringify(at) !== JSON.stringify(made.now)) return;
    var out = Object.assign({}, rows);
    out[aid] = Object.assign({}, out[aid]);
    out[aid][sid] = made.was;
    _saveGradeReturns(cid, out);
    return true;
  } catch (e) {
    _gradeStateFailed('putting back a grade that could not be returned', e);
  }
}

/* A returned copy as the score entries this class would hold for it: read
   the way a grade loaded from the server is, then fitted to the student's
   working entries (`own`): an entry the change did not touch is the
   working entry itself; a changed one is the working entry with the
   returned level, + or − and comments, so it keeps its date. Points work
   keeps one score; a class carries it once per competency (a score typed
   on this device) or once (a loaded class), and the returned grade is
   carried the way the class's other entries are.
   The copy is read whole, as the working copy is: calc.js applies what a
   piece measures now the same way in both sets. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {Record<string, any> | null | undefined} copy
 * @param {FvScoreEntry[] | null | undefined} own
 * @param {Record<string, FvScoreEntry[]>} working
 */
export function _gradeCopyEntries(cid, sid, aid, copy, own, working) {
  var a = _assessmentById(cid, aid);
  if (!a || !copy) return [];
  /** @type {Record<string, Record<string, B20BundleCell>>} */
  var cells = {};
  cells[sid] = {};
  cells[sid][aid] = {
    score: { value: copy.value, modifier: copy.modifier, comment: copy.comment, out_of: copy.out_of },
    tag_scores: Object.keys(copy.tags || {}).map(function (id) {
      return Object.assign({ tag_id: id }, copy.tags[id]);
    }),
    rubric_scores: Object.keys(copy.criteria || {}).map(function (id) {
      return Object.assign({ criterion_id: id }, copy.criteria[id]);
    }),
  };
  var built = _gradebookCellsToScoreCache(cid, getAssessments(cid), cells).scores[sid] || [];
  own = own || [];
  var keys = own.map(function (e) {
    return e.tagId;
  });
  if (isPointsScored(a) && built.length === 1) {
    var carried = _pointsScoreKeys(a, keys, working, built[0].tagId);
    built = carried.map(function (tid) {
      return Object.assign({}, built[0], { tagId: tid, id: aid + ':' + (tid || 'overall') });
    });
  }
  var comment = (
    own.find(function (e) {
      return e.note;
    }) || {}
  ).note;
  var sameComment = (comment || '') === (copy.comment || '');
  // In the working entries' order, so a changed grade reads back entry for entry.
  /** @param {FvScoreEntry} e */
  var at = function (e) {
    var i = keys.indexOf(e.tagId);
    return i < 0 ? keys.length : i;
  };
  built = built.slice().sort(function (x, y) {
    return at(x) - at(y);
  });
  return built.map(function (e) {
    var mine = own[keys.indexOf(e.tagId)];
    if (!mine) return e;
    var same =
      sameComment &&
      (mine.score == null || /** @type {unknown} */ (mine.score) === '' ? null : Number(mine.score)) === e.score &&
      _modAndOwnTotal(mine) === _modAndOwnTotal(e) &&
      (mine.critNote || '') === (e.critNote || '') &&
      (mine.critBeyond || '') === (e.critBeyond || '') &&
      (mine.critOwn || '') === (e.critOwn || '');
    if (same) return mine;
    var out = Object.assign({}, mine, { score: e.score });
    if (!sameComment) out.note = e.note;
    ['mod', 'outOf', 'critNote', 'critBeyond', 'critOwn'].forEach(function (f) {
      if (e[f]) out[f] = e[f];
      else delete out[f];
    });
    return out;
  });
}
/* The keys a points score is carried under for this class: the student's
   own working entries', else another student's on the same work, else
   every competency for a class kept on this device (as _setPointsScoreOne
   writes it) and the one key a loaded class has. */
/**
 * @param {FvAssessment} a
 * @param {(string | undefined)[]} own
 * @param {Record<string, FvScoreEntry[]>} working
 * @param {string | undefined} loadedKey
 * @returns {(string | undefined)[]}
 */
export function _pointsScoreKeys(a, own, working, loadedKey) {
  /** @param {(string | undefined)[]} ids */
  var distinct = function (ids) {
    return ids.filter(function (id, i) {
      return ids.indexOf(id) === i;
    });
  };
  if (own.length) return distinct(own);
  var sids = Object.keys(working || {});
  for (var i = 0; i < sids.length; i++) {
    var theirs = (Array.isArray(working[sids[i]]) ? working[sids[i]] : [])
      .filter(function (e) {
        return e && e.assessmentId === a.id;
      })
      .map(function (e) {
        return e.tagId;
      });
    if (theirs.length) return distinct(theirs);
  }
  var all = scoreTagIds(a);
  return !_writesEnabled() && all.length ? all : [loadedKey];
}

/* A local id became a server id (_rekey): the rows move with it, whether it
   named an assessment, a student, or a competency, criterion or checkbox
   inside a kept copy. */
/**
 * @param {string} cid
 * @param {string} localId
 * @param {string} serverId
 */
export function _rekeyGradeReturns(cid, localId, serverId) {
  delete (/** @type {AnyMap} */ (_returnedSets)[cid]);
  /** @type {Record<string, string>} */
  var map = {};
  map[localId] = serverId;
  _rekeyField('gradeReturns', cid, function (rows) {
    var changed = _rekeyObjectKey(rows, localId, serverId);
    Object.keys(rows || {}).forEach(function (aid) {
      if (_rekeyObjectKey(rows[aid], localId, serverId)) changed = true;
      Object.keys(rows[aid] || {}).forEach(function (sid) {
        var moved = GradeState.afterMove(rows[aid][sid], map, map, map);
        if (moved === rows[aid][sid]) return;
        rows[aid][sid] = moved;
        changed = true;
      });
    });
    return changed;
  });
}
/* moveRubricScores: an assessment's scores followed it to a copy of its
   rubric. Each grade keeps its state; the criteria and checkboxes inside
   its kept copies take their new ids (GradeState.afterMove). */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {Record<string, string>} criteria
 * @param {Record<string, string>} checks
 */
export function _repointGradeReturns(cid, aid, criteria, checks) {
  delete (/** @type {AnyMap} */ (_returnedSets)[cid]);
  if (!getGradeReturns(cid)[aid]) return;
  var rows = Object.assign({}, getGradeReturns(cid));
  var of = (rows[aid] = Object.assign({}, rows[aid]));
  var changed = false;
  Object.keys(of).forEach(function (sid) {
    var moved = GradeState.afterMove(of[sid], criteria, checks);
    if (moved === of[sid]) return;
    of[sid] = moved;
    changed = true;
  });
  if (changed) _saveGradeReturns(cid, rows);
}

// Assessments were deleted: their rows go with their scores.
/**
 * @param {string} cid
 * @param {Set<string>} validIds
 */
export function _dropGradeReturnsNotIn(cid, validIds) {
  var rows = getGradeReturns(cid);
  var gone = Object.keys(rows).filter(function (aid) {
    return !validIds.has(aid);
  });
  if (!gone.length) return;
  var out = Object.assign({}, rows);
  gone.forEach(function (aid) {
    delete out[aid];
  });
  _saveGradeReturns(cid, out);
}
// A withdrawn student was deleted for good: their rows go too.
/**
 * @param {string} cid
 * @param {string} sid
 */
export function _dropGradeReturnsOf(cid, sid) {
  var rows = getGradeReturns(cid);
  /** @type {Record<string, any> | null} */
  var out = null;
  Object.keys(rows).forEach(function (aid) {
    if (!rows[aid] || rows[aid][sid] === undefined) return;
    out = out || /** @type {Record<string, any>} */ (Object.assign({}, rows));
    out[aid] = Object.assign({}, rows[aid]);
    delete out[aid][sid];
    if (!Object.keys(out[aid]).length) delete out[aid];
  });
  if (out) _saveGradeReturns(cid, out);
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _serverGradeRows,
  _gradeRowsLook,
  _gradeWritesSeen,
  _fetchGradeReturns,
  _loadServerGradeReturns,
  _gradeScoresLoaded,
  _gradeReturnsLoaded,
  _cellEntries,
  _gradeCell,
  _savedScoresAreMine,
  _gradeCells,
  _gradeAfter,
  _gradeRule,
  _returnGrades,
  _sendReturns,
  _unreturn,
  _gradeCopyEntries,
  _pointsScoreKeys,
  _rekeyGradeReturns,
  _repointGradeReturns,
  _dropGradeReturnsNotIn,
  _dropGradeReturnsOf,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _refreshGradeReturnsSoon: {
    get: () => _refreshGradeReturnsSoon,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_refreshGradeReturnsSoon = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _gradeOf: { get: () => _gradeOf, set: value => (_gradeOf = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _gradeBefore: { get: () => _gradeBefore, set: value => (_gradeBefore = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  returnGrades: { get: () => returnGrades, set: value => (returnGrades = value), configurable: true },
});
