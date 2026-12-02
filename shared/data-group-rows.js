// @ts-check
/* Group work graded two ways: the group's rows and each student's rows (docs/plans/graded-for-plan.md;
   docs/decisions/2026-12-02-group-rows-and-student-rows.md). A row is what the teacher marks as one line: a rubric
   criterion on rubric work, a competency on work scored by competency. Points and Complete/Incomplete work has
   none. On pair or group work each row is graded for The Group (as all work was before) or for Each Student
   (assessment.eachStudent, row ids), and one member can be apart on one row (assessment.apart, student id → row
   ids); both ride in collab_config. A member's own rows are the Each Student rows and the rows they are apart on.
   The group's copy (Group grading in shared/data.js) carries and compares only rows that are the group's for both
   members; a piece with neither key is copied exactly as before. Unknown row ids and students no longer in a group
   are ignored here and dropped on the next save (_tidyGroupRows). Nothing here changes grade math. */

/* The rows of `a`: its rubric's criteria, else the competencies it is scored by (scoreTagIds). None on points or
   Complete/Incomplete work. Null when its rubric is not loaded, so nothing is dropped unseen. */
function groupRowIds(cid, a) {
  if (!a || isPointsScored(a)) return [];
  var rubricId = a.rubricId || a.rubric_id;
  if (rubricId && !getRubricById(cid, rubricId)) return null;
  return scoreTagIds(a, cid);
}

function _groupRowList(v) {
  return Array.isArray(v)
    ? v.filter(function (id) {
        return typeof id === 'string' && !!id;
      })
    : [];
}
function _groupRowApartOf(a) {
  return a && a.apart && typeof a.apart === 'object' && !Array.isArray(a.apart) ? a.apart : {};
}

/* What `a`'s two keys say, for the copy: { each, apart } (row id sets; apart by student), or null when nothing on
   it is anyone's own (no key, Individual or DIBELS work, points, every id unknown). */
function _groupRowSplit(cid, a) {
  if (!a || !(a.eachStudent || a.apart) || isDibelsScored(a)) return null;
  if (a.collaboration !== 'pair' && a.collaboration !== 'group') return null;
  var rows = groupRowIds(cid, a);
  if (!rows || !rows.length) return null;
  var each = {};
  var apart = {};
  var any = false;
  _groupRowList(a.eachStudent).forEach(function (id) {
    if (rows.indexOf(id) >= 0) each[id] = any = true;
  });
  var given = _groupRowApartOf(a);
  Object.keys(given).forEach(function (sid) {
    if (!getCollabGroupOf(a, sid)) return;
    _groupRowList(given[sid]).forEach(function (id) {
      if (rows.indexOf(id) < 0 || each[id]) return;
      (apart[sid] = apart[sid] || {})[id] = any = true;
    });
  });
  return any ? { each: each, apart: apart } : null;
}

/* The rows a copy between `sid` and `other` leaves alone: the Each Student rows and the rows either is apart on.
   Undefined with no split, which every group function reads as "the whole grade", as before. */
function _groupRowSkip(split, sid, other) {
  if (!split) return undefined;
  return Object.assign({}, split.each, split.apart[sid], split.apart[other]);
}

/* True when row `rowId` of `a` is graded for each student. */
function isRowForEachStudent(cid, a, rowId) {
  var split = _groupRowSplit(cid, a);
  return !!split && !!split.each[rowId];
}
/* True when `sid` is apart on row `rowId` of `a`: still in the group, marked on their own for that row. */
function isApartOnRow(cid, a, sid, rowId) {
  var split = _groupRowSplit(cid, a);
  return !!split && !!split.apart[sid] && !!split.apart[sid][rowId];
}

/* What a member's grade on `aid` is, for telling whether it changed. With `skip`, only the rows not in it, and the
   overall comment once (it is the group's, and every entry carries it). */
function _groupGradeKey(scores, sid, aid, skip) {
  var mine = (scores[sid] || []).filter(function (e) {
    return e && e.assessmentId === aid;
  });
  if (!skip) {
    return JSON.stringify(
      mine
        .map(function (e) {
          return [e.tagId, e.score, e.mod || 0, e.note || '', e.critNote || '', e.critBeyond || ''];
        })
        .sort(),
    );
  }
  var noted = mine.find(function (e) {
    return !!e.note;
  });
  var rows = mine
    .filter(function (e) {
      return !skip[e.tagId];
    })
    .map(function (e) {
      return [e.tagId, e.score, e.mod || 0, e.critNote || '', e.critBeyond || ''];
    });
  return JSON.stringify([rows.sort(), noted ? String(noted.note) : '']);
}
/* True when `sid` has nothing on `aid`: no score, mark or comment (with `skip`, on the rows not in it). */
function _groupGradeEmpty(scores, a, sid, skip) {
  return !(scores[sid] || []).some(function (e) {
    if (!e || e.assessmentId !== a.id) return false;
    if (e.note) return true;
    return !(skip && skip[e.tagId]) && (isScoreEntered(a, e) || !!e.critNote || !!e.critBeyond);
  });
}
/* A copy of `sid`'s entries on `aid`, to compare with after a write changes them in place. */
function _groupGradeSnap(scores, sid, aid) {
  return _cloneValue(
    (scores[sid] || []).filter(function (e) {
      return e && e.assessmentId === aid;
    }),
  );
}
/* `prior` (a _groupGradeSnap) as a key. */
function _groupPriorKey(prior, aid, skip) {
  return _groupGradeKey({ p: prior || [] }, 'p', aid, skip);
}
/* Whether linked member `m` holds a grade of their own on the group's rows: not the source's new grade, not its
   grade before (`prior`), and not nothing. Such a member moves to Graded Separately rather than be written over. */
function _hasOwnGroupGrade(scores, a, sid, m, prior, skip) {
  var key = _groupGradeKey(scores, m, a.id, skip);
  if (key === _groupGradeKey(scores, sid, a.id, skip) || key === _groupPriorKey(prior, a.id, skip)) return false;
  return !_groupGradeEmpty(scores, a, m, skip);
}

/* The row an Advanced Rubric checkbox belongs to: its criterion's id, or '' when it is on no criterion here. */
function _groupCheckRow(cid, a, checkId) {
  var rubric = _rubricForAssessment(cid, a);
  var hit = ((rubric && rubric.criteria) || []).find(function (c) {
    return (
      c &&
      (c.checks || []).some(function (k) {
        return k && k.id === checkId;
      })
    );
  });
  return hit ? hit.id : '';
}
/* `sid`'s ticked checkboxes on `a` that are on the group's rows (all of them with no `skip`). */
function _groupCheckIds(cid, a, sid, skip) {
  return getRubricCheckIds(cid, sid, a.id).filter(function (id) {
    return !skip || !skip[_groupCheckRow(cid, a, id)];
  });
}
/* Tick on each target what `sid` has ticked on the rows they share, and clear what `sid` has not. */
function _syncGroupChecks(cid, a, sid, targets, split) {
  var aid = a.id;
  targets.forEach(function (m) {
    var skip = _groupRowSkip(split, sid, m);
    var checks = _groupCheckIds(cid, a, sid, skip);
    var mine = _groupCheckIds(cid, a, m, skip);
    checks.forEach(function (id) {
      if (mine.indexOf(id) < 0) setRubricCheck(cid, m, aid, id, true);
    });
    mine.forEach(function (id) {
      if (checks.indexOf(id) < 0) setRubricCheck(cid, m, aid, id, false);
    });
  });
}

/* True when `sid` has a mark or comment on one of their own rows of `aid`: then Missing and Excused are held to
   the rule for individual work (canSetAssignmentStatus). */
function _ownGroupRowsHeld(cid, aid, sid) {
  var a = _assessmentById(cid, aid);
  var own = _groupRowSkip(_groupRowSplit(cid, a), sid, sid);
  if (!own) return false;
  return (getScores(cid)[sid] || []).some(function (e) {
    if (!e || e.assessmentId !== aid || !own[e.tagId]) return false;
    return isScoreEntered(a, e) || !!e.critNote || !!e.critBeyond || !!e.critOwn;
  });
}

/* An entry with no level, under `tid`, for member `m`: it carries `fields` (a line of their own, a comment). */
function _groupBareEntry(cid, a, m, tid, fields) {
  var entry = Object.assign(
    {
      id: m + ':' + a.id + ':' + tid,
      assessmentId: a.id,
      tagId: tid,
      score: isPointsScored(a) ? null : 0,
      date: a.date || courseToday(cid),
      type: scoreTypeFor(a),
      note: '',
    },
    fields,
  );
  entry.created = new Date().toISOString();
  return entry;
}

/* `m`'s entries for `aid` become `entries`. A Note for the Report stays on them, or on an empty entry when there are
   none. With `skip`, `m` keeps their entries on those rows and `entries` on them are left out; the overall comment
   in `entries` goes on every entry `m` keeps. */
function _replaceGroupEntries(cid, scores, a, m, entries, skip) {
  var aid = a.id;
  _scoresApart['gb-scores-' + cid] = true; // memory changes here; the save comes later
  var reportNote = getScoreReportNote(cid, m, aid);
  var noted = entries.find(function (e) {
    return !!e.note;
  });
  var note = skip && noted ? String(noted.note) : '';
  // The member's own lines (critOwn) are theirs: kept, never copied.
  var own = {};
  var kept = [];
  (scores[m] || []).forEach(function (e) {
    if (!e || e.assessmentId !== aid) return;
    if (skip && skip[e.tagId]) kept.push(Object.assign(e, { note: note }));
    else if (e.critOwn) own[e.tagId] = e.critOwn;
  });
  var next = entries
    .filter(function (e) {
      return !(skip && skip[e.tagId]);
    })
    .map(function (e) {
      var copy = _cloneValue(e);
      copy.id = m + ':' + aid + ':' + e.tagId;
      if (reportNote) copy.reportNote = reportNote;
      else delete copy.reportNote;
      if (own[e.tagId]) copy.critOwn = own[e.tagId];
      else delete copy.critOwn;
      delete own[e.tagId];
      return copy;
    });
  Object.keys(own).forEach(function (tid) {
    next.push(_groupBareEntry(cid, a, m, tid, { score: 0, critOwn: own[tid] }));
  });
  next = kept.concat(next);
  if (!next.length && (reportNote || note)) {
    next.push(_groupBareEntry(cid, a, m, _noteOnlyScoreKey(cid, a), { note: note, reportNote: reportNote }));
    if (!reportNote) delete next[0].reportNote;
  }
  scores[m] = (scores[m] || [])
    .filter(function (e) {
      return !(e && e.assessmentId === aid);
    })
    .concat(next);
}

/* ── The two keys, saved and loaded ─────────────────────────── */

/* Lay collab_config's group grade set aside and its two keys onto the cached assessment `a`, on a load (a key it
   lacks comes off). */
function _groupKeysFromConfig(a, config) {
  if (config && config.groupGradeAside) a.groupGradeAside = config.groupGradeAside;
  else delete a.groupGradeAside;
  _groupRowsFromConfig(a, config);
}
/* Lay the two keys onto `a` (a key `config` lacks comes off). */
function _groupRowsFromConfig(a, config) {
  var each = _groupRowList(config && config.eachStudent);
  if (each.length) a.eachStudent = each;
  else delete a.eachStudent;
  var apart = {};
  var given = _groupRowApartOf(config);
  Object.keys(given).forEach(function (sid) {
    var rows = _groupRowList(given[sid]);
    if (rows.length) apart[sid] = rows;
  });
  if (Object.keys(apart).length) a.apart = apart;
  else delete a.apart;
}
/* Put `a`'s two keys into `config` (_collabConfigFromAssessment). A student no longer in one of its pairs or
   groups, and a row apart that is Each Student, are left out. */
function _groupRowsIntoConfig(a, config) {
  var each = _groupRowList(a && a.eachStudent);
  if (each.length) config.eachStudent = each;
  var lists = (_canonicalCollabModeFromAssessment(a) === 'pairs' ? a.pairs : a && a.groups) || [];
  var apart = {};
  var given = _groupRowApartOf(a);
  Object.keys(given).forEach(function (sid) {
    var inGroup = lists.some(function (l) {
      return Array.isArray(l) && l.indexOf(sid) >= 0;
    });
    var rows = _groupRowList(given[sid]).filter(function (id) {
      return each.indexOf(id) < 0;
    });
    if (inGroup && rows.length) apart[sid] = rows;
  });
  if (Object.keys(apart).length) config.apart = apart;
}
/* The two keys as one string, for telling whether a save changed them. */
function _groupRowsSig(a) {
  return JSON.stringify([(a && a.eachStudent) || [], (a && a.apart) || {}]);
}
/* Before a save: row ids that are no longer rows of the piece, and students no longer in a group, come off. A piece
   whose rubric is not loaded is left as it is. */
function _tidyGroupRows(cid, list) {
  (list || []).forEach(function (a) {
    if (!a || !(a.eachStudent || a.apart)) return;
    var rows = groupRowIds(cid, a);
    if (!rows) return;
    var each = _groupRowList(a.eachStudent).filter(function (id, i, all) {
      return rows.indexOf(id) >= 0 && all.indexOf(id) === i;
    });
    var given = _groupRowApartOf(a);
    var apart = {};
    Object.keys(given).forEach(function (sid) {
      var mine = _groupRowList(given[sid]).filter(function (id, i, all) {
        return rows.indexOf(id) >= 0 && each.indexOf(id) < 0 && all.indexOf(id) === i;
      });
      if (mine.length && getCollabGroupOf(a, sid)) apart[sid] = mine;
    });
    _groupRowsFromConfig(a, { eachStudent: each, apart: apart });
  });
}
