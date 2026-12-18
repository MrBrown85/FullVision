// @ts-check
/* Recently Deleted (shared/data-recently-deleted.js): what a delete takes out of a class, and putting it back. A
   delete takes the piece out the way a delete always has (saveAssessments: its diff sends delete_assessment, and
   _cleanOrphanedScores takes its marks out of the class and the baseline); this holds a copy of all of it first, so
   Undo and Restore put it back as it was, in the class and the baseline together. Nothing here computes a grade. */

/**
 * What a delete took out of the class: put back as it was by Undo or Restore.
 */
export type RdSnap = {
  cid: string;
  aid: string;
  at: number;
  index: number;
  assessment: FvAssessment;
  scores: Record<string, FvScoreEntry[]>;
  statuses: ReturnType<typeof getAssignmentStatuses>;
  checks: ReturnType<typeof getRubricChecks>;
  prints: ReturnType<typeof getRubricPrints>;
  dibels: ReturnType<typeof getDibelsScores>;
  obs: Record<string, FvObservation[]>;
  returned: ReturnType<typeof getGradeReturns>[string] | null;
};

/**
 * The entries of a 'sid:aid' keyed record that belong to `aid`.
 **/
function _cellsOf<T>(rec: Record<string, T>, aid: string) {
  const out: Record<string, T> = {};
  Object.keys(rec || {}).forEach(function (k) {
    if (k.split(':').slice(1).join(':') === aid) out[k] = structuredClone(rec[k]);
  });
  return out;
}

export function _take(cid: string, aid: string): RdSnap | null {
  const list = (getAssessments(cid) || []) as FvAssessment[];
  const index = list.findIndex(function (a) {
    return a.id === aid;
  });
  if (index < 0) return null;
  const scores: Record<string, FvScoreEntry[]> = {};
  const all = (getScores(cid) || {}) as Record<string, FvScoreEntry[]>;
  Object.keys(all).forEach(function (sid) {
    const mine = (all[sid] || []).filter(function (e) {
      return e && e.assessmentId === aid;
    });
    if (mine.length) scores[sid] = structuredClone(mine);
  });
  const obs: Record<string, FvObservation[]> = {};
  const quick = getQuickObs(cid) || {};
  Object.keys(quick).forEach(function (sid) {
    const mine = (quick[sid] || []).filter(_linkedTo(aid));
    if (mine.length) obs[sid] = structuredClone(mine);
  });
  const returns = getGradeReturns(cid) || {};
  return {
    cid: cid,
    aid: aid,
    at: Date.now(),
    index: index,
    assessment: structuredClone(list[index]),
    scores: scores,
    statuses: _cellsOf(getAssignmentStatuses(cid), aid),
    checks: _cellsOf(getRubricChecks(cid), aid),
    prints: _cellsOf(getRubricPrints(cid), aid),
    dibels: _cellsOf(getDibelsScores(cid), aid),
    obs: obs,
    returned: returns[aid] === undefined ? null : structuredClone(returns[aid]),
  };
}

function _linkedTo(aid: string) {
  return function (o: FvObservation | null | undefined) {
    return !!(o && o.assignmentContext && o.assignmentContext.assessmentId === aid);
  };
}

/* Its linked observations leave the class on this page only: the server keeps them, hidden with the piece. */
export function _hideObservations(cid: string, aid: string) {
  const all = getQuickObs(cid) || {};
  const linked = _linkedTo(aid);
  let touched = false;
  Object.keys(all).forEach(function (sid) {
    const kept = (all[sid] || []).filter(function (o) {
      return !linked(o);
    });
    if (kept.length !== (all[sid] || []).length) touched = true;
    all[sid] = kept;
  });
  if (touched) saveQuickObs(cid, all);
}

/* Puts back what a delete took out, in the class and in the baseline together, so the next save sees no new piece
   and no new marks (and sends no create). A piece the server never had (its create was cancelled with the delete)
   goes back through saveAssessments, which sends its create, and its marks are sent again. */
export function _putBack(snap: RdSnap) {
  const cid = snap.cid;
  const aid = snap.aid;
  const sendable = !_isDemoSession() && _writesEnabled() && _isSendableId(aid);
  const list = (getAssessments(cid) || []).slice() as FvAssessment[];
  const there = list.some(function (a) {
    return a.id === aid;
  });
  _putScoresBack(snap);
  _merge('statuses', cid, getAssignmentStatuses(cid), snap.statuses);
  _merge('rubricChecks', cid, getRubricChecks(cid), snap.checks);
  _merge('rubricPrints', cid, getRubricPrints(cid), snap.prints);
  _merge('dibels', cid, getDibelsScores(cid), snap.dibels);
  const quick = getQuickObs(cid) || {};
  Object.keys(snap.obs).forEach(function (sid) {
    const ids = new Set(
      (quick[sid] || []).map(function (o) {
        return o && o.id;
      }),
    );
    quick[sid] = (quick[sid] || []).concat(
      snap.obs[sid].filter(function (o) {
        return !ids.has(o && o.id);
      }),
    );
  });
  if (Object.keys(snap.obs).length) saveQuickObs(cid, quick);
  if (snap.returned != null) {
    const rows = Object.assign({}, getGradeReturns(cid) || {});
    rows[aid] = structuredClone(snap.returned);
    _saveGradeReturns(cid, rows);
  }
  if (!there) list.splice(Math.min(snap.index, list.length), 0, structuredClone(snap.assessment));
  if (sendable) {
    if (!there) _saveCourseField('assessments', cid, list);
    _baselineBack(snap);
  } else if (!there) {
    saveAssessments(cid, list); // Demo Mode, or a piece the server never had: its create goes now
    // Its marks go too, as the whole list a delete saves (the grader is the one writer of scores).
    if (_writesEnabled()) Grader.deleteAssessmentScores(cid, aid, getScores(cid));
  }
}

/* A copy, saved whole: the class's list in memory is never changed in place (tests/scores-memory-guard.test.js). */
function _putScoresBack(snap: RdSnap) {
  const scores = structuredClone(getScores(snap.cid) || {}) as Record<string, FvScoreEntry[]>;
  Object.keys(snap.scores).forEach(function (sid) {
    scores[sid] = (scores[sid] || [])
      .filter(function (e) {
        return e.assessmentId !== snap.aid;
      })
      .concat(structuredClone(snap.scores[sid]));
  });
  _saveCourseField('scores', snap.cid, scores);
}

function _merge(field: string, cid: string, now: Record<string, unknown>, back: Record<string, unknown>) {
  if (!Object.keys(back).length) return;
  _saveCourseField(field, cid, Object.assign({}, now || {}, structuredClone(back)));
}

/** The baseline the next save is compared with gets the piece and its marks back.*/
function _baselineBack(snap: RdSnap) {
  const cid = snap.cid;
  if (_hasServerState('assessments', cid)) {
    const base = _serverState.assessments![cid] as FvAssessment[];
    if (
      !base.some(function (a) {
        return a.id === snap.aid;
      })
    )
      base.splice(Math.min(snap.index, base.length), 0, structuredClone(snap.assessment));
  }
  if (_hasServerState('scores', cid)) {
    const base = _serverState.scores![cid] as Record<string, FvScoreEntry[]>;
    Object.keys(snap.scores).forEach(function (sid) {
      base[sid] = (base[sid] || [])
        .filter(function (e) {
          return e.assessmentId !== snap.aid;
        })
        .concat(structuredClone(snap.scores[sid]));
    });
  }
  if (_hasServerState('statuses', cid)) Object.assign(_serverState.statuses![cid], structuredClone(snap.statuses));
}
