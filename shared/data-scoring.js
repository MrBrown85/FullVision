// @ts-check
/* data-scoring.js — Points-mode helpers, assignment statuses, group grading. Moved from shared/data.js
   on 2026-12-03 with scripts/split/cut.mjs, as text, unchanged. A plain script: it
   loads right before data.js on every page that loads that. */
/* ── Assignment Statuses (excused / not-submitted) ─────────── */
import { ClassCopies } from './class-copies.js';
import { COMPLETE_MAX_POINTS, isDibelsScored, isPointsScored, isScoreEntered, scoreTagIds } from './constants.js';
import { _isUuid, uid } from './data-utilities.js';
import {
  _saveRubricCriterionBeyondOne,
  _saveRubricCriterionCommentOne,
  _saveRubricCriterionNote,
  _saveScoreCommentOne,
  _saveTagCommentOne,
} from './data-report-notes.js';

/**
 * @param {string} cid
 */
export function getAssignmentStatuses(cid) {
  var seen = _studentsTodayScope;
  if (seen && seen.cid === cid) {
    _studentsTodayScope = null;
    /** @type {Record<string, string>} */
    var all;
    try {
      all = getAssignmentStatuses(cid) || {};
    } finally {
      _studentsTodayScope = seen;
    }
    /** @type {Record<string, string>} */
    var shown = {};
    Object.keys(all).forEach(function (key) {
      var aid = key.slice(key.indexOf(':') + 1);
      if (!(/** @type {NonNullable<typeof seen>} */ (seen).later[aid])) shown[key] = all[key];
    });
    return shown;
  }
  if (_cache.statuses[cid] !== undefined) return _cache.statuses[cid];
  try {
    return JSON.parse(/** @type {string} */ (ClassCopies.get('statuses', cid))) || {};
  } catch (e) {
    console.warn('Statuses parse fallback:', e);
    return {};
  }
}
/**
 * @param {string} cid
 * @param {Record<string, string>} obj
 */
export function saveAssignmentStatuses(cid, obj) {
  var kept = _keptText['gb-statuses-' + cid];
  _applyIdRekeysToStatuses(cid, obj);
  var prev = _loadPersistedCourseFieldSnapshot('statuses', cid, (_cache.statuses && _cache.statuses[cid]) || {});
  // This tab's own copy, not the saved copy another tab may have written.
  var before = _keptValue(kept, prev);
  if (before !== prev) _applyIdRekeysToStatuses(cid, before);
  var next = obj || {};
  _saveCourseField('statuses', cid, next);
  // Missing or Excused on a linked group member clears their copy of the
  // group grade; taking it off copies it back (Group grading).
  if (!_groupWriteDepth) _syncGroupStatuses(cid, before, next);
  if (!_writesEnabled() || !_isUuid(cid)) return true;
  var refusals = _writeRefusals;
  var baseline = _serverStateOr('statuses', cid, before);
  _persistStatusDiffToCanonical(baseline, next);
  _dismissOverriddenStatusWrites(cid, baseline, next);
  _rememberServerState('statuses', cid, next);
  // A refused write's cell goes back in the baseline (_onWriteRefused).
  return _writeRefusals === refusals;
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 */
export function getAssignmentStatus(cid, sid, aid) {
  return getAssignmentStatuses(cid)[sid + ':' + aid] || null;
}
/* Missing and Excused are for work that wasn't handed in. Neither is ever
   set on work that has a score or feedback: a level, points, a Complete or
   Incomplete mark, a DIBELS number, a criterion note or the Overall
   Comment. An observation linked to the work is not feedback on it
   (Assignment feedback, DECISIONS). Late is for work that was handed in, so
   it is always allowed, and a status already on a cell can always be taken
   off. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 */
export function hasScoreOrFeedback(cid, sid, aid) {
  var assess = _assessmentById(cid, aid);
  var entered = /** @type {FvScoreEntry[]} */ (getScores(cid)[sid] || []).some(function (e) {
    return (
      e &&
      e.assessmentId === aid &&
      (isScoreEntered(assess, e) || !!e.note || !!e.critNote || !!e.critBeyond || !!e.critOwn)
    );
  });
  if (entered) return true;
  var dibels = getDibelsScores(cid)[sid + ':' + aid];
  return !!dibels && Object.keys(dibels).length > 0;
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string | null | undefined} status
 */
export function canSetAssignmentStatus(cid, sid, aid, status) {
  if (status !== 'NS' && status !== 'EXC') return true;
  if (getAssignmentStatus(cid, sid, aid) === status) return true;
  // A linked group member's score is the group's copy; Missing or Excused
  // sets it aside (setAssignmentStatus, Group grading). A grade of their own
  // is held to the rule like anyone's.
  if (isLinkedGroupMember(cid, aid, sid) && _holdsGroupCopy(cid, aid, sid) && !_ownGroupRowsHeld(cid, aid, sid))
    return true;
  return !hasScoreOrFeedback(cid, sid, aid);
}
/* The other half of the rule: Missing or Excused work takes no score. A
   level, points or a Complete/Incomplete mark on it is refused by the score
   writers (upsertScore, setPointsScore, setCompletionMark), so a key, a
   typed number and a click all obey it; clearing a score always works.
   Taking the status off is how the work is scored. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 */
export function isScoreLocked(cid, sid, aid) {
  var status = getAssignmentStatus(cid, sid, aid);
  return status === 'NS' || status === 'EXC';
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string | null | undefined} status
 */
export function setAssignmentStatus(cid, sid, aid, status) {
  if (!canSetAssignmentStatus(cid, sid, aid, status)) return false;
  const st = getAssignmentStatuses(cid);
  const key = sid + ':' + aid;
  if (status) st[key] = status;
  else delete st[key];
  // saveAssignmentStatuses' diff sends the one set_score_status for this cell.
  return saveAssignmentStatuses(cid, st);
}
// Sets a cell's status the way a teacher means it: NS also clears the
// proficiency levels (0 deletes a tag score). On points and
// Complete/Incomplete work 0 is a real score that would outlive the NS, and
// calc.js already counts NS as 0, so the score is left alone. Returns true
// when the NS cleared scores, so callers can reset their score controls.
// Missing or Excused on work with a score or feedback is refused (false).
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string | null | undefined} status
 */
export function applyAssignmentStatus(cid, sid, aid, status) {
  if (!canSetAssignmentStatus(cid, sid, aid, status)) return false;
  setAssignmentStatus(cid, sid, aid, status);
  var assess = /** @type {FvAssessment[]} */ (getAssessments(cid)).find(function (a) {
    return a.id === aid;
  });
  if (status !== 'NS' || !assess || isPointsScored(assess)) return false;
  scoreTagIds(assess, cid).forEach(function (/** @type {string} */ tagId) {
    upsertScore(cid, sid, aid, tagId, 0, /** @type {FvAssessment} */ (assess).date || '', scoreTypeFor(assess), '');
  });
  return true;
}

/* ── end Draft and Returned (S0-F2) ── */

/* ── Points-mode helpers: one score → all tags ──────────────── */
// A cell's points, or null when it has no score. A 0 is a score.
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 */
export function getPointsScore(cid, sid, aid) {
  const scores = /** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid));
  const entries = scores[sid] || [];
  const entry = entries.find(e => e.assessmentId === aid && e.score != null && /** @type {any} */ (e.score) !== '');
  return entry ? Number(entry.score) : null;
}
/* Complete/Incomplete marks: 'complete', 'incomplete', or null when unmarked. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 */
export function getCompletionMark(cid, sid, aid) {
  const entry = /** @type {FvScoreEntry[]} */ (getScores(cid)[sid] || []).find(e => e.assessmentId === aid);
  if (!entry || entry.score == null) return null;
  return Number(entry.score) > 0 ? 'complete' : 'incomplete';
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string | null | undefined} mark
 */
export function _setCompletionMarkOne(cid, sid, aid, mark) {
  if (mark === 'complete') return setPointsScore(cid, sid, aid, COMPLETE_MAX_POINTS);
  if (mark === 'incomplete') return setPointsScore(cid, sid, aid, 0);
  const scores = /** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid));
  const before = (scores[sid] || []).length;
  scores[sid] = (scores[sid] || []).filter(e => e.assessmentId !== aid);
  if (scores[sid].length !== before) saveScores(cid, scores);
  return scores;
}
// rawScore null clears the cell; 0 is a score of 0. outOf, its own total: _ownTotalPass.
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {any} rawScore
 * @param {number | null | undefined} [outOf]
 */
export function _setPointsScoreOne(cid, sid, aid, rawScore, outOf) {
  const assess = /** @type {FvAssessment[]} */ (getAssessments(cid)).find(a => a.id === aid);
  if (!assess) return;
  const tagIds = scoreTagIds(assess);
  const scores = /** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid));
  if (!scores[sid]) scores[sid] = [];
  if (rawScore == null || rawScore === '') {
    const kept = scores[sid].filter(e => e.assessmentId !== aid);
    if (kept.length === scores[sid].length) return scores;
    scores[sid] = kept;
    saveScores(cid, scores);
    return scores;
  }
  let changed = false;
  tagIds.forEach((/** @type {string} */ tid) => {
    const entry = scores[sid].find(e => e.assessmentId === aid && e.tagId === tid);
    if (entry) {
      if (entry.score !== rawScore) {
        entry.score = rawScore;
        changed = true;
      }
    } else if (rawScore >= 0) {
      scores[sid].push({
        id: uid(),
        assessmentId: aid,
        tagId: tid,
        score: rawScore,
        date: assess.date || courseToday(cid),
        type: scoreTypeFor(assess),
        note: '',
        created: new Date().toISOString(),
      });
      changed = true;
    }
  });
  // saveScores' diff sends the one upsert_score for this cell, with its own total.
  if (_ownTotalPass(scores[sid], aid, outOf) || changed) saveScores(cid, scores);
  return scores;
}

/* ── Group grading ──────────────────────────────────────────────
   Pair and Group work is graded once per group, the Teams way: a level,
   + / −, points or mark, criterion comment, checkbox or Overall Comment
   saved for one member is copied to every other member still graded with
   the group. Each member keeps real score rows, so grades, reports and the
   gradebook read them like anyone's.
   - Grade Separately takes a member out (assessment.gradedSeparately, in
     collab_config): they keep their copy and changes stop reaching them.
     Back to Group Grade puts them back and copies the group's grade again.
   - A member whose grade already differs from the group's (graded before
     the groups were made, or moved from another group) is never written
     over: the first group edit moves them to Graded Separately instead.
   - Missing, Excused and Late stay per student. A member who is Missing or
     Excused gets no group grade, and marking them clears their copy; taking
     the status off copies the group's grade back. When the last member
     holding the grade is marked, it is set aside on the assessment
     (groupGradeAside, in collab_config) and comes back with the first status
     taken off. A member whose grade is their own can't be marked.
   - The Note for the Report and DIBELS stay per student; DIBELS work is
     never graded by group. */

/* The pair or group `sid` is in on assessment `a`: { kind, index, members },
   or null for individual work, DIBELS and students in no group. */
/**
 * @param {FvAssessment | null | undefined} a
 * @param {string} sid
 */
export function getCollabGroupOf(a, sid) {
  if (!a || !sid || isDibelsScored(a)) return null;
  var kind = a.collaboration === 'pair' ? 'pair' : a.collaboration === 'group' ? 'group' : null;
  if (!kind) return null;
  var list = (kind === 'pair' ? a.pairs : a.groups) || [];
  for (var i = 0; i < list.length; i++) {
    if (Array.isArray(list[i]) && list[i].indexOf(sid) >= 0) return { kind: kind, index: i, members: list[i] };
  }
  return null;
}
/**
 * @param {any} group
 */
export function collabGroupLabel(group) {
  return (group.kind === 'pair' ? 'Pair ' : 'Group ') + (group.index + 1);
}
/**
 * @param {FvAssessment | null | undefined} a
 * @param {string} sid
 */
export function isGradedSeparately(a, sid) {
  return !!a && Array.isArray(a.gradedSeparately) && a.gradedSeparately.indexOf(sid) >= 0;
}
/* True when `sid` takes the group grade on `aid`: in a pair or group and
   not graded separately. A Missing or Excused member is still linked; they
   just get no grade while the status is on. */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string} sid
 */
export function isLinkedGroupMember(cid, aid, sid) {
  var a = _assessmentById(cid, aid);
  return !!getCollabGroupOf(a, sid) && !isGradedSeparately(a, sid);
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 */
export function isGroupWithheld(cid, sid, aid) {
  var status = getAssignmentStatus(cid, sid, aid);
  return status === 'NS' || status === 'EXC';
}
/* Whether `sid` is on the class's roster. A withdrawn student is not
   (withdrawStudent takes them off getStudents and puts their marks aside),
   and no group write may touch them: their marks stay as they were until
   they are re-enrolled. */
/**
 * @param {string} cid
 * @param {string} sid
 */
export function _onRoster(cid, sid) {
  return /** @type {FvStudent[]} */ (getStudents(cid) || []).some(function (s) {
    return s && s.id === sid;
  });
}
/* The other members of `sid`'s group still graded with it, on the roster.
   Every group write (the fill, Back to Group Grade, the Missing or Excused
   clear and copy-back, the grade set aside) lists its members here. */
/**
 * @param {string} cid
 * @param {FvAssessment | null | undefined} a
 * @param {string} sid
 */
export function _linkedGroupPeers(cid, a, sid) {
  var group = getCollabGroupOf(a, sid);
  if (!group) return [];
  return group.members.filter(function (m) {
    return m !== sid && !isGradedSeparately(a, m) && _onRoster(cid, m);
  });
}

/* How Pair or Group work is graded, step by step, for every grading view:
   a unit per group ({ group, members, linked, source }: the members on the
   roster, those still graded with it, and the one its grade is drawn from,
   the first linked member who isn't Missing or Excused), each followed by
   its members graded separately ({ sid, separateFrom }), then everyone in
   no group ({ sid }). `order` is the roster's ids in the view's order. Null
   when `a` isn't graded by group. */
/**
 * @param {string} cid
 * @param {FvAssessment | null | undefined} a
 * @param {string[]} order
 */
export function groupGradingUnits(cid, a, order) {
  /** @type {'pairs' | 'groups' | null} */
  var kind =
    a && !isDibelsScored(a)
      ? a.collaboration === 'pair'
        ? 'pairs'
        : a.collaboration === 'group'
          ? 'groups'
          : null
      : null;
  var lists = (kind && /** @type {FvAssessment} */ (a)[kind]) || [];
  if (!lists.length) return null;
  /** @type {Record<string, boolean>} */
  var known = {};
  order.forEach(function (id) {
    known[id] = true;
  });
  /** @type {Record<string, any>[]} */
  var units = [];
  /** @type {Record<string, boolean>} */
  var placed = {};
  lists.forEach(function (list, index) {
    var members = (list || []).filter(function (m) {
      return known[m];
    });
    members.forEach(function (m) {
      placed[m] = true;
    });
    var group = { kind: kind === 'pairs' ? 'pair' : 'group', index: index, members: members };
    var linked = members.filter(function (m) {
      return !isGradedSeparately(a, m);
    });
    if (linked.length) {
      var source =
        linked.find(function (m) {
          return !isGroupWithheld(cid, m, /** @type {FvAssessment} */ (a).id);
        }) || linked[0];
      units.push({ group: group, members: members, linked: linked, source: source });
    }
    members.forEach(function (m) {
      if (isGradedSeparately(a, m)) units.push({ sid: m, separateFrom: group });
    });
  });
  order.forEach(function (id) {
    if (!placed[id]) units.push({ sid: id });
  });
  return units;
}

/* The member Back to Group Grade would copy `sid`'s grade from, or null
   when nothing would be copied (no other member still graded with the
   group who isn't Missing or Excused, or `sid` is Missing or Excused). */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string} sid
 */
export function backToGroupGradeSource(cid, aid, sid) {
  if (isGroupWithheld(cid, sid, aid)) return null;
  return _groupGradeHolder(cid, aid, sid);
}
/* The other linked member who isn't Missing or Excused that `sid`'s group
   grade is drawn from: one with a grade first. Null when there is none. */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string} sid
 */
export function _groupGradeHolder(cid, aid, sid) {
  var a = _assessmentById(cid, aid);
  var scores = /** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid));
  var split = _groupRowSplit(cid, a); // shared/data-group-rows.js: the rows that are a member's own
  if (split === _GROUP_ROWS_UNKNOWN) return null; // nothing is copied while the rows cannot be worked out
  var peers = _linkedGroupPeers(cid, a, sid).filter(function (m) {
    return !isGroupWithheld(cid, m, aid);
  });
  return (
    peers.find(function (m) {
      return !_groupGradeEmpty(scores, a, m, _groupRowSkip(split, sid, m));
    }) ||
    peers[0] ||
    null
  );
}
/* True when `sid`'s grade on `aid` is the group's copy: the same as the
   member it is drawn from, or there is nobody else to draw it from. */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string} sid
 */
export function _holdsGroupCopy(cid, aid, sid) {
  var from = _groupGradeHolder(cid, aid, sid);
  if (!from) return true;
  var scores = /** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid));
  var skip = _groupRowSkip(_groupRowSplit(cid, _assessmentById(cid, aid)), sid, from);
  return _groupGradeKey(scores, sid, aid, skip) === _groupGradeKey(scores, from, aid, skip);
}

/* Copy `sid`'s grade on `aid` to the other linked members who aren't
   Missing or Excused (or only to `onlyTo`). With `prior`, `sid`'s grade
   before this write (_groupGradeSnap), a member whose grade matched neither
   it nor nothing had a grade of their own: they move to Graded Separately
   instead of being written over. Nothing is copied from a member who is
   graded separately, Missing or Excused. Only the rows that are the group's
   for both are copied and compared (shared/data-group-rows.js). */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string} sid
 * @param {any} prior
 * @param {string | null | undefined} [onlyTo]
 */
export function _syncGroupFrom(cid, aid, sid, prior, onlyTo) {
  var a = _assessmentById(cid, aid);
  if (!a || !isLinkedGroupMember(cid, aid, sid) || isGroupWithheld(cid, sid, aid) || !_onRoster(cid, sid)) return;
  var targets = _linkedGroupPeers(cid, a, sid).filter(function (m) {
    return (!onlyTo || m === onlyTo) && !isGroupWithheld(cid, m, aid);
  });
  if (!targets.length || _groupRowsBlocked(cid, a)) return;
  _groupWriteDepth++;
  try {
    var scores = /** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid));
    var split = _groupRowSplit(cid, a);
    if (prior != null) {
      var own = targets.filter(function (m) {
        return _hasOwnGroupGrade(scores, a, sid, m, prior, _groupRowSkip(split, sid, m));
      });
      if (own.length) {
        var assessments = /** @type {FvAssessment[]} */ (getAssessments(cid));
        var stored = /** @type {FvAssessment} */ (
          assessments.find(function (x) {
            return x.id === aid;
          })
        );
        stored.gradedSeparately = (stored.gradedSeparately || []).concat(own);
        saveAssessments(cid, assessments);
        a = _assessmentById(cid, aid);
        targets = targets.filter(function (m) {
          return own.indexOf(m) < 0;
        });
      }
    }
    var source = (scores[sid] || []).filter(function (e) {
      return e && e.assessmentId === aid;
    });
    /** @type {Record<string, FvScoreEntry>} */
    var bySourceTag = {};
    source.forEach(function (e) {
      bySourceTag[/** @type {string} */ (e.tagId)] = e;
    });
    var changed = false;
    targets.forEach(function (m) {
      var skip = _groupRowSkip(split, sid, m);
      if (_groupGradeKey(scores, m, aid, skip) === _groupGradeKey(scores, sid, aid, skip)) return;
      // The diff save sends values and new comments but not cleared ones,
      // so a comment the source no longer has is cleared first.
      if (getScoreComment(cid, m, aid) && !getScoreComment(cid, sid, aid)) saveScoreComment(cid, m, aid, '');
      (scores[m] || []).forEach(function (e) {
        if (!e || e.assessmentId !== aid || (skip && skip[/** @type {string} */ (e.tagId)])) return;
        var src = bySourceTag[/** @type {string} */ (e.tagId)] || {};
        ['critNote', 'critBeyond'].forEach(function (field) {
          if (!e[field] || src[field]) return;
          if (_rubricCriterionById(cid, a, /** @type {string} */ (e.tagId)))
            _saveRubricCriterionNote(cid, m, aid, /** @type {string} */ (e.tagId), '', field);
          else if (field === 'critNote') saveTagComment(cid, m, aid, /** @type {string} */ (e.tagId), '');
        });
      });
      scores = /** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid));
      _replaceGroupEntries(cid, scores, a, m, source, skip);
      changed = true;
    });
    if (changed) saveScores(cid, scores);
    _syncGroupChecks(cid, a, sid, targets, split);
    if (changed) _broadcastChange(cid, 'scores');
  } finally {
    _groupWriteDepth--;
  }
}

/* Copy the group's grade onto `sid` alone: from a member holding it, else
   the grade set aside when every member was Missing or Excused. With
   nothing to copy, `sid` keeps what they have. */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string} sid
 */
export function _copyGroupGradeTo(cid, aid, sid) {
  var from = backToGroupGradeSource(cid, aid, sid);
  var a = _assessmentById(cid, aid);
  var skip = _groupRowSkip(_groupRowSplit(cid, a), sid, from);
  if (
    (!from || _groupGradeEmpty(/** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid)), a, from, skip)) &&
    _restoreGroupGradeAside(cid, aid, sid)
  )
    return;
  if (from) _syncGroupFrom(cid, aid, from, null, sid);
}

/* The stored assessment and its group's linked members, for the grade set
   aside. */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string} sid
 */
export function _groupAsideOf(cid, aid, sid) {
  var assessments = /** @type {FvAssessment[]} */ (getAssessments(cid));
  var stored = assessments.find(function (x) {
    return x.id === aid;
  });
  if (!stored || !isLinkedGroupMember(cid, aid, sid)) return null;
  return { assessments: assessments, stored: stored, members: [sid].concat(_linkedGroupPeers(cid, stored, sid)) };
}
/* Keep `saved` ({ entries, checks }) as the group's grade under `sid`, or
   with null drop what the group has set aside. */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string} sid
 * @param {{ entries: any[], checks: string[] } | null} saved
 */
export function _setGroupGradeAside(cid, aid, sid, saved) {
  var at = _groupAsideOf(cid, aid, sid);
  if (!at) return;
  var aside = Object.assign({}, at.stored.groupGradeAside);
  var before = JSON.stringify(aside);
  at.members.forEach(function (m) {
    delete aside[m];
  });
  if (saved) aside[sid] = saved;
  if (JSON.stringify(aside) === before) return;
  if (Object.keys(aside).length) at.stored.groupGradeAside = aside;
  else delete at.stored.groupGradeAside;
  saveAssessments(cid, at.assessments);
}
/* Put the group's grade set aside back on `sid`, when they have none and
   aren't Missing or Excused. True when it was put back. */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string} sid
 */
export function _restoreGroupGradeAside(cid, aid, sid) {
  var at = _groupAsideOf(cid, aid, sid);
  var a = _assessmentById(cid, aid);
  if (!at || !at.stored.groupGradeAside || isGroupWithheld(cid, sid, aid) || _groupRowsBlocked(cid, a)) return false;
  var holder = at.members.find(function (m) {
    return /** @type {NonNullable<typeof at>} */ (at).stored.groupGradeAside[m];
  });
  var scores = /** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid));
  var own = _groupRowSkip(_groupRowSplit(cid, a), sid, sid); // the rows that are sid's own stay as they are
  if (!holder || !_groupGradeEmpty(scores, a, sid, own)) return false;
  var saved = at.stored.groupGradeAside[holder];
  _groupWriteDepth++;
  try {
    _replaceGroupEntries(cid, scores, a, sid, saved.entries || [], own);
    saveScores(cid, scores);
    (saved.checks || []).forEach(function (/** @type {string} */ id) {
      if (!own || !own[_groupCheckRow(cid, a, id)]) setRubricCheck(cid, sid, aid, id, true);
    });
  } finally {
    _groupWriteDepth--;
  }
  _setGroupGradeAside(cid, aid, sid, null);
  _broadcastChange(cid, 'scores');
  return true;
}

/* Remove `sid`'s copy of the group grade on `aid` (the group's rows only;
   their own rows stay). When nobody else holds it, it is set aside first. */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string} sid
 */
export function _clearGroupCopy(cid, aid, sid) {
  var a = _assessmentById(cid, aid);
  if (!a || _groupRowsBlocked(cid, a)) return;
  var split = _groupRowSplit(cid, a);
  var own = _groupRowSkip(split, sid, sid);
  var checks = _groupCheckIds(cid, a, sid, own);
  var from = _groupGradeHolder(cid, aid, sid);
  var held = /** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid));
  var fromEmpty = !from || _groupGradeEmpty(held, a, from, _groupRowSkip(split, sid, from));
  if (fromEmpty && (!_groupGradeEmpty(held, a, sid, own) || checks.length)) {
    var mine = _groupGradeSnap(held, sid, aid);
    _setGroupGradeAside(cid, aid, sid, { entries: _groupAsideEntries(mine, own), checks: checks });
  }
  _groupWriteDepth++;
  try {
    if (getScoreComment(cid, sid, aid)) saveScoreComment(cid, sid, aid, '');
    var scores = /** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid));
    if (own || _groupGradeKey(scores, sid, aid) !== '[]') {
      _replaceGroupEntries(cid, scores, a, sid, [], own);
      saveScores(cid, scores);
    }
    _groupCheckIds(cid, a, sid, own).forEach(function (id) {
      setRubricCheck(cid, sid, aid, id, false);
    });
  } finally {
    _groupWriteDepth--;
  }
}

/* Grade Separately (on) or Back to Group Grade (off). */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string} sid
 * @param {unknown} on
 */
export function setGradedSeparately(cid, aid, sid, on) {
  var assessments = /** @type {FvAssessment[]} */ (getAssessments(cid));
  var a = assessments.find(function (x) {
    return x.id === aid;
  });
  if (!a || !getCollabGroupOf(a, sid) || isGradedSeparately(a, sid) === !!on) return false;
  if (!on && _groupRowsBlocked(cid, a)) return false; // the rows cannot be worked out: nothing is copied
  var list = (a.gradedSeparately || []).filter(function (id) {
    return id !== sid;
  });
  if (on) list.push(sid);
  if (list.length) a.gradedSeparately = list;
  else delete a.gradedSeparately;
  saveAssessments(cid, assessments);
  if (!on) _copyGroupGradeTo(cid, aid, sid);
  return true;
}

/* A grade write for one student: `write` runs, then (outermost write only)
   the student's grade is copied to the rest of their group. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {Function} write
 * @param {IArguments} args
 */
export function _groupWrite(cid, sid, aid, write, args) {
  var outer = _groupWriteDepth === 0;
  var prior =
    outer && isLinkedGroupMember(cid, aid, sid)
      ? _groupGradeSnap(/** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid)), sid, aid)
      : null;
  _groupWriteDepth++;
  var out;
  try {
    out = write.apply(null, args);
  } finally {
    _groupWriteDepth--;
  }
  if (prior != null) _syncGroupFrom(cid, aid, sid, prior);
  return out;
}
// Missing and Excused work takes no score (isScoreLocked): refused (false).
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} tid
 * @param {any} scoreVal
 * @param {string} [date]
 * @param {string | undefined} [type]
 * @param {string} [note]
 * @param {number | undefined} [mod]  -1, 0 or 1 (normalizeScoreMod coerces it)
 */
export function upsertScore(cid, sid, aid, tid, scoreVal, date, type, note, mod) {
  'use strict';
  if (isScoreLocked(cid, sid, aid) && isScoreEntered(_assessmentById(cid, aid), { score: scoreVal })) return false;
  return _groupWrite(cid, sid, aid, _upsertScoreOne, arguments);
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {any} rawScore
 * @param {number | null | undefined} [outOf]
 */
export function setPointsScore(cid, sid, aid, rawScore, outOf) {
  'use strict';
  if (isScoreLocked(cid, sid, aid) && rawScore != null && rawScore !== '') return false;
  return _groupWrite(cid, sid, aid, _setPointsScoreOne, arguments);
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string | null | undefined} mark
 */
export function setCompletionMark(cid, sid, aid, mark) {
  'use strict';
  if (isScoreLocked(cid, sid, aid) && mark) return false;
  return _groupWrite(cid, sid, aid, _setCompletionMarkOne, arguments);
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} text
 */
export function saveScoreComment(cid, sid, aid, text) {
  'use strict';
  return _groupWrite(cid, sid, aid, _saveScoreCommentOne, arguments);
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} criterionId
 * @param {string} text
 */
export function saveRubricCriterionComment(cid, sid, aid, criterionId, text) {
  'use strict';
  return _groupWrite(cid, sid, aid, _saveRubricCriterionCommentOne, arguments);
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} criterionId
 * @param {string} text
 */
export function saveRubricCriterionBeyond(cid, sid, aid, criterionId, text) {
  'use strict';
  return _groupWrite(cid, sid, aid, _saveRubricCriterionBeyondOne, arguments);
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} tagId
 * @param {string} text
 */
export function saveTagComment(cid, sid, aid, tagId, text) {
  'use strict';
  return _groupWrite(cid, sid, aid, _saveTagCommentOne, arguments);
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} checkId
 * @param {boolean} on
 */
export function setRubricCheck(cid, sid, aid, checkId, on) {
  'use strict';
  return _groupWrite(cid, sid, aid, _setRubricCheckOne, arguments);
}

/* Every linked member's grade in `scores`, for saveScores to tell which a
   whole-blob save (clearing a cell, an undo) changed. Null when the class
   has no group work. */
/**
 * @param {string} cid
 * @param {Record<string, FvScoreEntry[]>} scores
 */
export function _groupGradesIn(cid, scores) {
  /** @type {{ aid: string, sid: string, group: string[], snap: any, own: any }[]} */
  var linked = [];
  /** @type {FvAssessment[]} */ (getAssessments(cid)).forEach(function (a) {
    if (!a || isDibelsScored(a) || (a.collaboration !== 'pair' && a.collaboration !== 'group')) return;
    var split = _groupRowSplit(cid, a);
    ((a.collaboration === 'pair' ? a.pairs : a.groups) || []).forEach(function (members) {
      (members || []).forEach(function (sid) {
        if (!isGradedSeparately(a, sid) && _onRoster(cid, sid)) {
          var own = _groupRowSkip(split, sid, sid); // a change on their own rows alone is theirs
          var snap = _groupGradeSnap(scores || {}, sid, a.id);
          linked.push({ aid: a.id, sid: sid, group: members, snap: snap, own: own });
        }
      });
    });
  });
  return linked.length ? linked : null;
}
/* After a whole-blob save, copy each changed group from its first member
   changed on the group's rows. */
/**
 * @param {string} cid
 * @param {{ aid: string, sid: string, group: string[], snap: any, own: any }[]} before
 * @param {Record<string, FvScoreEntry[]>} scores
 */
export function _syncChangedGroups(cid, before, scores) {
  /** @type {string[][]} */
  var synced = [];
  before.forEach(function (l) {
    if (synced.indexOf(l.group) >= 0 || isGroupWithheld(cid, l.sid, l.aid)) return;
    if (_groupGradeKey(scores, l.sid, l.aid, l.own) === _groupPriorKey(l.snap, l.aid, l.own)) return;
    synced.push(l.group);
    _syncGroupFrom(cid, l.aid, l.sid, l.snap);
  });
}

/* After a status save, clear the copy of a linked member who became
   Missing or Excused and copy the group's grade back to one who stopped
   being either. */
/**
 * @param {string} cid
 * @param {Record<string, string> | undefined} prev
 * @param {Record<string, string> | undefined} next
 */
export function _syncGroupStatuses(cid, prev, next) {
  var withheld = function (/** @type {string | undefined} */ v) {
    return v === 'NS' || v === 'EXC';
  };
  /** @type {Record<string, boolean>} */
  var keys = {};
  Object.keys(prev || {}).forEach(function (k) {
    keys[k] = true;
  });
  Object.keys(next || {}).forEach(function (k) {
    keys[k] = true;
  });
  Object.keys(keys).forEach(function (key) {
    var was = withheld((prev || {})[key]);
    var now = withheld((next || {})[key]);
    if (was === now) return;
    var cut = key.indexOf(':');
    var sid = key.slice(0, cut);
    var aid = key.slice(cut + 1);
    if (!isLinkedGroupMember(cid, aid, sid)) return;
    if (now) _clearGroupCopy(cid, aid, sid);
    else _copyGroupGradeTo(cid, aid, sid);
  });
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _setCompletionMarkOne,
  _setPointsScoreOne,
  getCollabGroupOf,
  collabGroupLabel,
  isLinkedGroupMember,
  _onRoster,
  _linkedGroupPeers,
  groupGradingUnits,
  _syncGroupFrom,
  _copyGroupGradeTo,
  _groupAsideOf,
  _setGroupGradeAside,
  _restoreGroupGradeAside,
  _clearGroupCopy,
  _groupWrite,
  _groupGradesIn,
  _syncChangedGroups,
  _syncGroupStatuses,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  getAssignmentStatuses: {
    get: () => getAssignmentStatuses,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getAssignmentStatuses = value),
    configurable: true,
  },
  saveAssignmentStatuses: {
    get: () => saveAssignmentStatuses,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (saveAssignmentStatuses = value),
    configurable: true,
  },
  getAssignmentStatus: {
    get: () => getAssignmentStatus,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getAssignmentStatus = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  hasScoreOrFeedback: { get: () => hasScoreOrFeedback, set: value => (hasScoreOrFeedback = value), configurable: true },
  canSetAssignmentStatus: {
    get: () => canSetAssignmentStatus,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (canSetAssignmentStatus = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  isScoreLocked: { get: () => isScoreLocked, set: value => (isScoreLocked = value), configurable: true },
  setAssignmentStatus: {
    get: () => setAssignmentStatus,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (setAssignmentStatus = value),
    configurable: true,
  },
  applyAssignmentStatus: {
    get: () => applyAssignmentStatus,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (applyAssignmentStatus = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getPointsScore: { get: () => getPointsScore, set: value => (getPointsScore = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getCompletionMark: { get: () => getCompletionMark, set: value => (getCompletionMark = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  isGradedSeparately: { get: () => isGradedSeparately, set: value => (isGradedSeparately = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  isGroupWithheld: { get: () => isGroupWithheld, set: value => (isGroupWithheld = value), configurable: true },
  backToGroupGradeSource: {
    get: () => backToGroupGradeSource,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (backToGroupGradeSource = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _groupGradeHolder: { get: () => _groupGradeHolder, set: value => (_groupGradeHolder = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _holdsGroupCopy: { get: () => _holdsGroupCopy, set: value => (_holdsGroupCopy = value), configurable: true },
  setGradedSeparately: {
    get: () => setGradedSeparately,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (setGradedSeparately = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  upsertScore: { get: () => upsertScore, set: value => (upsertScore = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  setPointsScore: { get: () => setPointsScore, set: value => (setPointsScore = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  setCompletionMark: { get: () => setCompletionMark, set: value => (setCompletionMark = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  saveScoreComment: { get: () => saveScoreComment, set: value => (saveScoreComment = value), configurable: true },
  saveRubricCriterionComment: {
    get: () => saveRubricCriterionComment,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (saveRubricCriterionComment = value),
    configurable: true,
  },
  saveRubricCriterionBeyond: {
    get: () => saveRubricCriterionBeyond,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (saveRubricCriterionBeyond = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  saveTagComment: { get: () => saveTagComment, set: value => (saveTagComment = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  setRubricCheck: { get: () => setRubricCheck, set: value => (setRubricCheck = value), configurable: true },
});
