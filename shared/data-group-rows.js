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
   Complete/Incomplete work. Null when its rubric is not loaded (or no longer in the class), so nothing is dropped
   or copied unseen. */
import { scoreTypeFor } from './data-write-scores.js';

/**
 * @param {string} cid
 * @param {FvAssessment | null | undefined} a
 */
export function groupRowIds(cid, a) {
  if (!a || isPointsScored(a)) return [];
  var rubricId = a.rubricId || a.rubric_id;
  if (rubricId && !getRubricById(cid, rubricId)) return null;
  return scoreTagIds(a, cid);
}

/**
 * @param {unknown} v
 * @returns {string[]}
 */
export function _groupRowList(v) {
  return Array.isArray(v)
    ? v.filter(
        /** @param {unknown} id */ function (id) {
          return typeof id === 'string' && !!id;
        },
      )
    : [];
}
/**
 * @param {FvAssessment | B20CollabSource | import('../types/strict/L2-19').CollabKeys | null | undefined} a
 * @returns {Record<string, unknown>}
 */
export function _groupRowApartOf(a) {
  return a && a.apart && typeof a.apart === 'object' && !Array.isArray(a.apart) ? a.apart : {};
}

/* The ids the two keys may name on `a`, as a set: its rows, every competency it links (one taken off the class keeps
   its link, so Re-link can put it back), and any id a mark on it still sits under (a criterion or rubric taken off).
   Empty on points work. Null when the rows cannot be worked out (its rubric is not loaded): then nothing is copied
   and nothing is dropped. */
/**
 * @param {string} cid
 * @param {FvAssessment} a
 * @returns {import('../types/strict/L2-19').RowSet | null}
 */
export function _groupKeyIds(cid, a) {
  if (isPointsScored(a)) return {};
  var rows = groupRowIds(cid, a);
  if (!rows) return null;
  /** @type {Record<string, boolean>} */
  var ids = {};
  rows.concat(a.rubricId || a.rubric_id ? [] : _groupRowList(a.tagIds)).forEach(
    /** @param {string} id */ function (id) {
      ids[id] = true;
    },
  );
  var scores = getScores(cid);
  Object.keys(scores).forEach(function (sid) {
    (scores[sid] || []).forEach(
      /** @param {import('../types/strict/L2-19').GroupEntry} e */ function (e) {
        if (e && e.assessmentId === a.id && e.tagId) ids[e.tagId] = true;
      },
    );
  });
  return ids;
}

/* What a split is when `a` carries keys but its rows cannot be worked out: every group function then does nothing. */
/** @type {Readonly<import('../types/strict/L2-19').GroupSplit>} */
export var _GROUP_ROWS_UNKNOWN = Object.freeze({ unknown: true, each: Object.freeze({}), apart: Object.freeze({}) });

/* What `a`'s two keys say, for the copy: { each, apart } (row id sets; apart by student), null when nothing on it is
   anyone's own (no key, Individual or DIBELS work, points, every id unknown), or _GROUP_ROWS_UNKNOWN. */
/**
 * @param {string} cid
 * @param {FvAssessment | null | undefined} a
 * @returns {import('../types/strict/L2-19').GroupSplit | null}
 */
export function _groupRowSplit(cid, a) {
  if (!a || !(a.eachStudent || a.apart) || isDibelsScored(a)) return null;
  if (a.collaboration !== 'pair' && a.collaboration !== 'group') return null;
  var found = _groupKeyIds(cid, a);
  if (!found) return _GROUP_ROWS_UNKNOWN;
  /** @type {Record<string, boolean>} */
  var rows = found;
  /** @type {import('../types/strict/L2-19').RowSet} */
  var each = {};
  /** @type {Record<string, import('../types/strict/L2-19').RowSet>} */
  var apart = {};
  var any = false;
  _groupRowList(a.eachStudent).forEach(
    /** @param {string} id */ function (id) {
      if (rows[id]) each[id] = any = true;
    },
  );
  var given = _groupRowApartOf(a);
  Object.keys(given).forEach(function (sid) {
    if (!getCollabGroupOf(a, sid)) return;
    _groupRowList(given[sid]).forEach(
      /** @param {string} id */ function (id) {
        if (!rows[id] || each[id]) return;
        (apart[sid] = apart[sid] || {})[id] = any = true;
      },
    );
  });
  return any ? { each: each, apart: apart } : null;
}
/* True when `a` carries keys whose rows cannot be worked out: the group's copy then writes no member (fail closed). */
/**
 * @param {string} cid
 * @param {FvAssessment | null | undefined} a
 */
export function _groupRowsBlocked(cid, a) {
  return _groupRowSplit(cid, a) === _GROUP_ROWS_UNKNOWN;
}

/* The rows a copy between `sid` and `other` leaves alone: the Each Student rows and the rows either is apart on.
   Undefined with no split, which every group function reads as "the whole grade", as before. */
/**
 * @param {import('../types/strict/L2-19').GroupSplit | null | undefined} split
 * @param {string} sid
 * @param {string} other
 * @returns {import('../types/strict/L2-19').RowSet | undefined}
 */
export function _groupRowSkip(split, sid, other) {
  if (!split) return undefined;
  return Object.assign({}, split.each, split.apart[sid], split.apart[other]);
}

/* True when row `rowId` of `a` is graded for each student. */
/**
 * @param {string} cid
 * @param {FvAssessment | null | undefined} a
 * @param {string} rowId
 */
export function isRowForEachStudent(cid, a, rowId) {
  var split = _groupRowSplit(cid, a);
  return !!split && !!split.each[rowId];
}
/* True when `sid` is apart on row `rowId` of `a`: still in the group, marked on their own for that row. */
/**
 * @param {string} cid
 * @param {FvAssessment | null | undefined} a
 * @param {string} sid
 * @param {string} rowId
 */
export function isApartOnRow(cid, a, sid, rowId) {
  var split = _groupRowSplit(cid, a);
  return !!split && !!split.apart[sid] && !!split.apart[sid][rowId];
}

/* What a member's grade on `aid` is, for telling whether it changed. With `skip`, only the rows not in it, and the
   overall comment once (it is the group's, and every entry carries it). */
/**
 * @param {import('../types/strict/L2-19').GroupScores} scores
 * @param {string} sid
 * @param {string} aid
 * @param {import('../types/strict/L2-19').RowSet | undefined} [skip]
 */
export function _groupGradeKey(scores, sid, aid, skip) {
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
/**
 * @param {import('../types/strict/L2-19').GroupScores} scores
 * @param {FvAssessment} a
 * @param {string} sid
 * @param {import('../types/strict/L2-19').RowSet | undefined} [skip]
 */
export function _groupGradeEmpty(scores, a, sid, skip) {
  return !(scores[sid] || []).some(function (e) {
    if (!e || e.assessmentId !== a.id) return false;
    if (e.note) return true;
    return !(skip && skip[e.tagId]) && (isScoreEntered(a, e) || !!e.critNote || !!e.critBeyond);
  });
}
/* A copy of `sid`'s entries on `aid`, to compare with after a write changes them in place. */
/**
 * @param {import('../types/strict/L2-19').GroupScores} scores
 * @param {string} sid
 * @param {string} aid
 */
export function _groupGradeSnap(scores, sid, aid) {
  return _cloneValue(
    (scores[sid] || []).filter(function (e) {
      return e && e.assessmentId === aid;
    }),
  );
}
/* `prior` (a _groupGradeSnap) as a key. */
/**
 * @param {import('../types/strict/L2-19').GroupEntry[] | null | undefined} prior
 * @param {string} aid
 * @param {import('../types/strict/L2-19').RowSet | undefined} [skip]
 */
export function _groupPriorKey(prior, aid, skip) {
  return _groupGradeKey({ p: prior || [] }, 'p', aid, skip);
}
/* Whether linked member `m` holds a grade of their own on the group's rows: not the source's new grade, not its
   grade before (`prior`), and not nothing. Such a member moves to Graded Separately rather than be written over. */
/**
 * @param {import('../types/strict/L2-19').GroupScores} scores
 * @param {FvAssessment} a
 * @param {string} sid
 * @param {string} m
 * @param {import('../types/strict/L2-19').GroupEntry[] | null | undefined} prior
 * @param {import('../types/strict/L2-19').RowSet | undefined} [skip]
 */
export function _hasOwnGroupGrade(scores, a, sid, m, prior, skip) {
  var key = _groupGradeKey(scores, m, a.id, skip);
  if (key === _groupGradeKey(scores, sid, a.id, skip) || key === _groupPriorKey(prior, a.id, skip)) return false;
  return !_groupGradeEmpty(scores, a, m, skip);
}

/* The row an Advanced Rubric checkbox belongs to: its criterion's id, or '' when it is on no criterion here. */
/**
 * @param {string} cid
 * @param {FvAssessment} a
 * @param {string} checkId
 */
export function _groupCheckRow(cid, a, checkId) {
  var rubric = _rubricForAssessment(cid, a);
  var hit = ((rubric && rubric.criteria) || []).find(
    /** @param {FvCriterion} c */ function (c) {
      return (
        c &&
        (c.checks || []).some(
          /** @param {FvRubricCheck} k */ function (k) {
            return k && k.id === checkId;
          },
        )
      );
    },
  );
  return hit ? hit.id : '';
}
/* `sid`'s ticked checkboxes on `a` that are on the group's rows (all of them with no `skip`). */
/**
 * @param {string} cid
 * @param {FvAssessment} a
 * @param {string} sid
 * @param {import('../types/strict/L2-19').RowSet | undefined} [skip]
 */
export function _groupCheckIds(cid, a, sid, skip) {
  return getRubricCheckIds(cid, sid, a.id).filter(function (id) {
    return !skip || !skip[_groupCheckRow(cid, a, id)];
  });
}
/* Tick on each target what `sid` has ticked on the rows they share, and clear what `sid` has not. */
/**
 * @param {string} cid
 * @param {FvAssessment} a
 * @param {string} sid
 * @param {string[]} targets
 * @param {import('../types/strict/L2-19').GroupSplit | null | undefined} split
 */
export function _syncGroupChecks(cid, a, sid, targets, split) {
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

/* True when `sid` has a mark or comment on one of their own rows of `aid` (on any row, when the rows cannot be worked
   out): then a fill (Mark Blank Cells) passes them by, as it does any scored student (isBlankForStatus). */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string} sid
 */
export function _ownGroupRowsHeld(cid, aid, sid) {
  var a = _assessmentById(cid, aid);
  var split = _groupRowSplit(cid, a);
  var own = _groupRowSkip(split, sid, sid);
  if (!own) return false;
  return (getScores(cid)[sid] || []).some(
    /** @param {import("../types/strict/L2-19.js").GroupEntry} e */ function (e) {
      if (
        !e ||
        e.assessmentId !== aid ||
        (!(/** @type {import('../types/strict/L2-19').RowSet} */ (own)[e.tagId]) && split !== _GROUP_ROWS_UNKNOWN)
      )
        return false;
      return isScoreEntered(a, e) || !!e.critNote || !!e.critBeyond || !!e.critOwn;
    },
  );
}

/* An entry with no level, under `tid`, for member `m`: it carries `fields` (a line of their own, a comment). */
/**
 * @param {string} cid
 * @param {FvAssessment} a
 * @param {string} m
 * @param {string} tid
 * @param {FvScoreEntry} fields
 */
export function _groupBareEntry(cid, a, m, tid, fields) {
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
/**
 * @param {string} cid
 * @param {import('../types/strict/L2-19').GroupScores} scores
 * @param {FvAssessment} a
 * @param {string} m
 * @param {import('../types/strict/L2-19').GroupEntry[]} entries
 * @param {import('../types/strict/L2-19').RowSet | undefined} [skip]
 */
export function _replaceGroupEntries(cid, scores, a, m, entries, skip) {
  var aid = a.id;
  _scoresApart['gb-scores-' + cid] = true; // memory changes here; the save comes later
  var reportNote = getScoreReportNote(cid, m, aid);
  var noted = entries.find(function (e) {
    return !!e.note;
  });
  var note = skip && noted ? String(noted.note) : '';
  // The member's own lines (critOwn) are theirs: kept, never copied.
  /** @type {Record<string, string>} */
  var own = {};
  /** @type {import('../types/strict/L2-19').GroupEntry[]} */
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
/**
 * @param {FvAssessment} a
 * @param {import('../types/strict/L2-19').CollabKeys | null | undefined} config
 */
export function _groupKeysFromConfig(a, config) {
  if (config && config.groupGradeAside) a.groupGradeAside = config.groupGradeAside;
  else delete a.groupGradeAside;
  _groupRowsFromConfig(a, config);
}
/* Lay the two keys onto `a` (a key `config` lacks comes off). */
/**
 * @param {FvAssessment} a
 * @param {import('../types/strict/L2-19').CollabKeys | null | undefined} config
 */
export function _groupRowsFromConfig(a, config) {
  var each = _groupRowList(config && config.eachStudent);
  if (each.length) a.eachStudent = each;
  else delete a.eachStudent;
  /** @type {Record<string, string[]>} */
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
/**
 * @param {FvAssessment | B20CollabSource} a
 * @param {import('../types/strict/L2-19').CollabKeys} config
 */
export function _groupRowsIntoConfig(a, config) {
  var each = _groupRowList(a && a.eachStudent);
  if (each.length) config.eachStudent = each;
  var lists = (_canonicalCollabModeFromAssessment(a) === 'pairs' ? a.pairs : a && a.groups) || [];
  /** @type {Record<string, string[]>} */
  var apart = {};
  var given = _groupRowApartOf(a);
  Object.keys(given).forEach(function (sid) {
    var inGroup = lists.some(function (/** @type {unknown} */ l) {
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
/**
 * @param {FvAssessment | null | undefined} a
 */
export function _groupRowsSig(a) {
  return JSON.stringify([(a && a.eachStudent) || [], (a && a.apart) || {}]);
}
/* Before a save: an id re-keyed to the server's (a criterion, competency or student made offline) takes the server's
   id; then ids that are not rows of the piece, and students no longer in a group, come off. Only when the rows are
   known: a piece whose rubric is not loaded keeps its keys as they are. */
/**
 * @param {string} cid
 * @param {FvAssessment[] | null | undefined} list
 */
export function _tidyGroupRows(cid, list) {
  (list || []).forEach(function (a) {
    if (!a || !(a.eachStudent || a.apart)) return;
    var found = _groupKeyIds(cid, a);
    if (!found) return;
    /** @type {Record<string, boolean>} */
    var rows = found;
    var kind = a.rubricId || a.rubric_id ? 'criterion' : 'tag';
    var now = function (/** @type {string} */ id) {
      return _resolveKnownId(kind, id);
    };
    var each = _groupRowList(a.eachStudent)
      .map(now)
      .filter(function (id, i, all) {
        return !!rows[id] && all.indexOf(id) === i;
      });
    var given = _groupRowApartOf(a);
    /** @type {Record<string, string[]>} */
    var apart = {};
    Object.keys(given).forEach(function (was) {
      var sid = _resolveKnownId('student', was);
      var mine = _groupRowList(given[was])
        .map(now)
        .concat(apart[sid] || [])
        .filter(function (id, i, all) {
          return !!rows[id] && each.indexOf(id) < 0 && all.indexOf(id) === i;
        });
      if (mine.length && getCollabGroupOf(a, sid)) apart[sid] = mine;
    });
    _groupRowsFromConfig(a, { eachStudent: each, apart: apart });
  });
}

/* The entries a Missing member's grade is set aside as (_clearGroupCopy): the group's rows, and the overall comment
   (the group's, whichever row it sits on: a comment with no mark sits under the first row, which may be Each
   Student). `mine` is the member's entries on the piece; `own` their own rows. */
/**
 * @param {import('../types/strict/L2-19').GroupEntry[]} mine
 * @param {Record<string, unknown> | null | undefined} own
 */
export function _groupAsideEntries(mine, own) {
  var entries = mine
    .filter(function (e) {
      return !(own && own[e.tagId]);
    })
    .map(function (e) {
      var copy = _cloneValue(e);
      delete copy.id;
      delete copy.reportNote;
      return copy;
    });
  var noted = mine.find(function (e) {
    return !!e.note;
  });
  if (noted && !entries.some((/** @type {any} */ e) => !!e.note)) {
    var bare = { assessmentId: noted.assessmentId, tagId: noted.tagId, score: 0, date: noted.date, type: noted.type };
    entries.push(Object.assign(bare, { note: noted.note, created: noted.created }));
  }
  return entries;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  groupRowIds,
  _groupRowList,
  _groupRowApartOf,
  _GROUP_ROWS_UNKNOWN,
  _groupRowSplit,
  _groupRowsBlocked,
  _groupRowSkip,
  isRowForEachStudent,
  isApartOnRow,
  _groupGradeKey,
  _groupGradeEmpty,
  _groupGradeSnap,
  _groupPriorKey,
  _hasOwnGroupGrade,
  _groupCheckRow,
  _groupCheckIds,
  _syncGroupChecks,
  _ownGroupRowsHeld,
  _groupBareEntry,
  _replaceGroupEntries,
  _groupKeysFromConfig,
  _groupRowsFromConfig,
  _groupRowsIntoConfig,
  _groupRowsSig,
  _tidyGroupRows,
  _groupAsideEntries,
});
