// @ts-check
/* gb-calc.js — Proficiency calculation engine for FullVision */

/**
 * @typedef {Object} Score
 * @property {number} score - Proficiency level (0-4)
 * @property {string} date - ISO date string (YYYY-MM-DD)
 * @property {string} type - 'summative' or 'formative'
 * @property {string} tagId - Learning tag ID
 * @property {string} assessmentId - Assessment ID
 * @property {number} [rawPoints] - Original points if converted from points mode
 * @property {number | null} [outOf] - A points score's own total for this student (a question that doesn't count for them), or none: the piece's total
 */

/**
 * @typedef {Object} ReportTerm - A reporting term, as getReportingTerms gives it
 * @property {number} ordinal
 * @property {string} [label]
 * @property {string} [ends_on]
 * @property {string} [endsOn]
 */

/**
 * @typedef {Object} GradeBadge - One part of a student's overall grade (studentGradeBadges)
 * @property {string} text
 * @property {number} level
 * @property {string} [grade]
 * @property {string} [pct]
 * @property {string} [basis]
 * @property {string} [title]
 */

/**
 * @typedef {{ kind: 'points', points: number, base: number, criteria: number | null, factor: number, category: string | null }
 *   | { kind: 'percent', factor: number, category: string | null }
 *   | { kind: 'uncategorized' }
 *   | { kind: 'zero', category: string }} CourseWorth - What one assessment is worth in the course % (assessmentCourseWorth)
 */

/**
 * @typedef {Object} CalcCell - What assessmentCellValue gives for one student's cell
 * @property {string} kind
 * @property {number} value
 * @property {number} level
 * @property {string} text
 * @property {string | null} status
 * @property {boolean} late
 * @property {string | null} mark
 * @property {boolean} outOfRange
 * @property {number | null} outOf
 * @property {{ period: string, level: string | null }} dibels - Set on a DIBELS cell
 * @property {number | null} percent - Set on a cell shown as a % beside its level
 * @property {string} percentText - Set with percent
 */

/** @typedef {{ counts: Record<number, number>, ids: Record<number, string[]>, avg: number | null, count: number, id?: string, kind?: string, name?: string }} GridRow - One row of a class grid: students by level (id, kind and name are added for a rubric's rows) */
/** @typedef {{ name: string, before: any, after: any }} ChangeExample - One student whose grade a setting change moves */

/* ── Memoization caches ─────────────────────────────────────── */
import { quizAnswerText } from './quiz-try-rules.js';

/** @type {Record<string, any>} */
export var _tagScoresCache = {};
/** @type {Record<string, any>} */
export var _criterionIndexCache = {};
/** @type {Record<string, number>} */
export var _tagProfCache = {};
/** @type {Record<string, any>} */
export var _awCache = {};
/** @type {Record<string, any>} */
export var _assessMapCache = {}; // cid → Map<assessmentId, assessment> — avoids O(n) find per score
/** @type {Record<string, any>} */
export var _sectionByIdCache = {}; // cid → Map<sectionId, section>      — avoids repeated getSections().find()
/** @type {Record<string, null | number | (number | null)>} */
export var _assessmentOverallCache = {};
/** @type {Record<string, number | null>} */
export var _categoryAvgCache = {};
/** @type {Record<string, { Q: number | null; R: number | null; S: string | null; }>} */
export var _courseLetterCache = {};
/** @type {Record<string, any>} */
export var _pieceIndexCache = {}; // cid → Map<assessmentId, { keys, fed }>: what each piece of work measures now
/** @type {Record<string, any>} */
export var _pieceRankCache = {}; // cid → Map<assessmentId, n>: the order same-date pieces count in
/** @type {Record<string, any>} */
export var _orderedEntriesCache = {}; // class, term, set and student → the student's score entries in counting order
/** @type {Record<string, any>} */
export var _countedScoresCache = {}; // class, term, set, student and competency → getCountedTagScores, with what it was made from

/* ── The score set and its reader ──────────────────────────────
   Every score, status, points score, Complete/Incomplete mark, Overall
   Comment and DIBELS number this file works with is read through _scoreRead,
   and nowhere else in it (tests/calc-score-reader.test.js fails on a direct
   read). No calculation asks the data layer for a score itself.

   _scoreSet names the set of scores in use
   (docs/plans/student-page-build-plan.md 1.2 and 1.3):
   - 'all': the teacher's working copy, every score the data layer holds.
     Every calculation uses it unless it is run inside withReturnedOnly.
   - 'returned': only what students have been given. For each student and
     piece of work: the working copy where nothing is a draft, the grade as
     it was last returned where a draft sits on a returned grade, and
     nothing where a grade was never returned.
   The two sets differ only in what scores() gives. Everything below this
   block is the same calculation for both. The set is part of every cache
   key (_ck), so the two never share a cached number. */
export var _scoreSet = 'all';

/** Run `fn` with returned grades only, and give back what it returns: every
 * grade worked out inside it leaves drafts out. The set in use before is put
 * back when `fn` ends, also when it throws, the way readAsOfTerm puts the
 * report in view back. Calls can sit inside each other. `fn` must finish at
 * once: one that returns a promise would do the rest of its work with every
 * score, drafts included, so that is refused.
 * @param {() => any} fn
 */
export function withReturnedOnly(fn) {
  var was = _scoreSet;
  var result;
  _scoreSet = 'returned';
  try {
    result = fn();
  } finally {
    _scoreSet = was;
  }
  if (result && typeof result.then === 'function') {
    throw new Error(
      'withReturnedOnly was given work that does not finish at once (it returned a promise). ' +
        'The rest of that work would count drafts. Work the grades out first, then wait.',
    );
  }
  return result;
}

/** @type {{ cid: string, scale: any } | null} */
export var _scaleOverride = null; // a draft scale for one class, while withGradingScale (teacher/calc-scale.js) runs
/**
 * @param {string} cid
 */
export function _scaleOf(cid) {
  return _scaleOverride && _scaleOverride.cid === cid ? _scaleOverride.scale : getGradingScale(cid);
}

/* ── Missing work left out ─────────────────────────────────────
   The student page's Overview shows a student their grade now and the
   grade if they handed in their missing work. The second is the same
   calculation with that student's Missing work read as Excused: left out
   of the course %, so the rest of their work stands for it, at their usual
   level and with the category weights as they are. No formula here
   changes; only what status() reads for those pieces. Proficiency already
   leaves Missing work out (STATUS_EFFECT), so only the % and letter move.
   The left-out pieces are part of every cache key (_ck), so this never
   shares a cached number with the real grade. */
/** @type {{ sid: string, ids: Record<string, boolean> | null, key: string } | null} */
export var _leftOut = null; // { sid, ids: { aid: true } | null, key } while withMissingLeftOut runs

/** Run `fn` with one student's Missing work left out of their grade (read
 * as Excused), and give back what it returns. `assessmentIds` names the
 * pieces; null or omitted means every Missing piece. The state before is
 * put back when `fn` ends, also when it throws. `fn` must finish at once,
 * as for withReturnedOnly.
 * @param {string} studentId
 * @param {string[] | null | undefined} assessmentIds
 * @param {() => any} fn
 */
export function withMissingLeftOut(studentId, assessmentIds, fn) {
  var was = _leftOut;
  /** @type {Record<string, boolean> | null} */
  var ids = null;
  if (assessmentIds) {
    ids = {};
    assessmentIds.forEach(function (aid) {
      // ids was set to {} just above.
      /** @type {Record<string, boolean>} */ (ids)[aid] = true;
    });
  }
  _leftOut = {
    sid: studentId,
    ids: ids,
    key: studentId + ':' + (assessmentIds ? assessmentIds.slice().sort().join(',') : '*'),
  };
  var result;
  try {
    result = fn();
  } finally {
    _leftOut = was;
  }
  if (result && typeof result.then === 'function') {
    throw new Error('withMissingLeftOut was given work that does not finish at once (it returned a promise).');
  }
  return result;
}

/**
 * @param {string} sid
 * @param {string} aid
 */
export function _isLeftOut(sid, aid) {
  return !!(_leftOut && _leftOut.sid === sid && (!_leftOut.ids || _leftOut.ids[aid]));
}

/* Whether a value is a set of scores as the reader's scores() gives it: a
   plain object of { studentId: [entries] }. A list, a Map, a promise or a
   student whose scores are not a list would not throw further down. Each
   would read as "this student has no scores", and every grade would come
   out blank with no error. */
/**
 * @param {any} value
 */
export function _isScoreMap(value) {
  if (!value || typeof value !== 'object') return false;
  // A plain object only: a list, a Map, a promise each has its own prototype.
  var proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  return Object.keys(value).every(function (sid) {
    return Array.isArray(value[sid]);
  });
}

export var _scoreRead = {
  // Every student's score entries in the class: { [studentId]: [entry] }.
  scores: function (/** @type {string} */ cid) {
    if (_scoreSet === 'all') return getScores(cid);
    /* Returned only. The data layer builds that set (getReturnedScores), in
       the shape above, from the working copy and each grade's returned
       copy; this file works no draft rule out itself. When the set cannot
       be had (an unknown set, no builder loaded, a builder that gives
       nothing, or gives anything but that shape) this stops with an error.
       It never falls back to every score: that would show a draft to a
       family. A student who is not in the set, or whose list is empty, has
       no returned grade, and is given none. */
    if (_scoreSet !== 'returned') {
      throw new Error('calc.js has no set of scores called "' + _scoreSet + '". No grade was worked out.');
    }
    if (typeof getReturnedScores !== 'function') {
      throw new Error(
        'Returned grades were asked for, but nothing loaded here can give them. ' +
          'No grade was worked out, so no draft is shown.',
      );
    }
    var returned = getReturnedScores(cid);
    if (!returned || typeof returned !== 'object') {
      throw new Error(
        'Returned grades were asked for, but none came back for this class. ' +
          'No grade was worked out, so no draft is shown.',
      );
    }
    if (!_isScoreMap(returned)) {
      throw new Error(
        'Returned grades were asked for, but what came back for this class is not a set of scores ' +
          '(each student with a list). No grade was worked out, so no draft is shown.',
      );
    }
    return returned;
  },
  /* Every status in the class: { 'studentId:assessmentId': 'NS' | 'EXC' | 'LATE' }.
     The same in both sets: Missing, Excused and Late are never drafts. They
     show and count as soon as they are set (plan 1.2; Colin's answer 7). */
  statuses: function (/** @type {string} */ cid) {
    return getAssignmentStatuses(cid);
  },
  /* One student's status on one assessment, or null. Missing work being
     left out (withMissingLeftOut) reads as Excused. */
  status: function (/** @type {string} */ cid, /** @type {string} */ sid, /** @type {string} */ aid) {
    var s = _scoreRead.statuses(cid)[sid + ':' + aid] || null;
    return s === 'NS' && _isLeftOut(sid, aid) ? 'EXC' : s;
  },
  /* A points score, or null when none is entered; 0 is a score. `piece` is
     the assessment, and the score is read from the one entry that holds it
     (_pieceScoreEntry). Given only the assessment's id, it is the first
     entry with a score, as the data layer's own reader gives it. */
  pointsScore: function (
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {CalcAssessment | string} */ piece,
  ) {
    var entry = _pieceScoreEntry(cid, sid, piece, _holdsPoints);
    return entry ? Number(entry.score) : null;
  },
  /* A Complete/Incomplete mark: 'complete', 'incomplete', or null when unmarked. `piece` as for pointsScore. */
  completionMark: function (
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {CalcAssessment | string} */ piece,
  ) {
    var entry = _pieceScoreEntry(cid, sid, piece, null);
    if (!entry || entry.score == null) return null;
    return Number(entry.score) > 0 ? 'complete' : 'incomplete';
  },
  // The Overall Comment on one piece of work, or ''.
  comment: function (/** @type {string} */ cid, /** @type {string} */ sid, /** @type {string} */ aid) {
    var entry = (_scoreRead.scores(cid)[sid] || []).find(function (/** @type {CalcEntry} */ e) {
      return e && e.assessmentId === aid && e.note;
    });
    return entry ? String(entry.note) : '';
  },
  /* One window's DIBELS numbers, or null. A reading record, never a grade,
     and it has no Draft or Returned state: the same in both sets. */
  dibels: function (
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ period,
  ) {
    return getDibelsScore(cid, sid, aid, period);
  },
};

/* ── Reporting term scope ──────────────────────────────────────
   Teachers grade cumulatively; a reporting term is a checkpoint
   (docs/DECISIONS.md, "Reporting periods" 2; Colin, 2026-11-03). While a
   term is active for a class (the Reports page makes the report's term
   active), every grade is the year to date as of that term's end date:
   every assessment dated on or before it, and undated work. Work dated
   after it doesn't count. With no term active (the gradebook, dashboard
   and student page, which always show the year so far) nothing here
   changes a result. The term's own window (assessmentInTermWindow) is for
   what describes this term only: Start of Term, Generate's trend, the This
   Term lists. Cache keys carry the term, so switching terms never needs a
   cache clear. */
/** @type {Record<string, any>} */
export var _activeTerm = {}; // cid → { ordinal, label, startsOn, endsOn } | undefined

/**
 * Make one reporting term (by ordinal) the report in view for a class, or null for the year so far.
 * @param {string} cid
 * @param {number | string | null | undefined} ordinal
 */
export function setActiveTerm(cid, ordinal) {
  if (ordinal == null || ordinal === '' || ordinal === 'all') {
    delete _activeTerm[cid];
    return null;
  }
  var terms = typeof getReportingTerms === 'function' ? getReportingTerms(cid) : [];
  var term = terms.find(function (/** @type {CalcEntry} */ t) {
    return Number(t.ordinal) === Number(ordinal);
  });
  if (!term) {
    delete _activeTerm[cid];
    return null;
  }
  _activeTerm[cid] = {
    ordinal: Number(term.ordinal),
    label: term.label,
    startsOn: term.startsOn || term.starts_on,
    endsOn: term.endsOn || term.ends_on,
  };
  return _activeTerm[cid];
}

/**
 * The reporting term a class's grades are read as of, or null for the year so far.
 * @param {string} cid
 */
export function getActiveTerm(cid) {
  return _activeTerm[cid] || null;
}

/**
 * @param {string} cid
 */
export function _termKey(cid) {
  var t = _activeTerm[cid];
  // A day in place of a term (_readAsOfDate) keys by that day.
  return t ? '@' + (t.asOf ? 'd' + t.asOf : t.ordinal) : '';
}

/* Cache key prefix for a class: the class id, the active term and the score
   set in use ('c1#all', 'c1@2#all', 'c1@2#returned'). */
/**
 * @param {string} cid
 */
export function _ck(cid) {
  _freshCaches();
  return cid + _termKey(cid) + '#' + _scoreSet + (_leftOut ? '!' + _leftOut.key : '');
}

/**
 * @param {CalcAssessment} a
 */
export function _assessmentDate(a) {
  return (a && (a.date || a.dateAssigned || a.assigned_at || a.date_assigned)) || '';
}

/** Whether an assessment counts in the grade in view: the year to date as of
 * the active term's end (undated, or dated on or before it); true when no
 * term is active.
 * @param {string} cid
 * @param {CalcAssessment} a
 */
export function assessmentInYearToDate(cid, a) {
  var t = _activeTerm[cid];
  if (!t) return true;
  var d = _assessmentDate(a);
  if (!d) return true;
  return !t.endsOn || d <= t.endsOn;
}

/** Whether an assessment is dated inside the active term's own dates (true
 * when no term is active). For what describes this term only, never a grade.
 * @param {string} cid
 * @param {CalcAssessment} a
 */
export function assessmentInTermWindow(cid, a) {
  var t = _activeTerm[cid];
  if (!t) return true;
  var d = _assessmentDate(a);
  if (!d) return false;
  return d >= t.startsOn && d <= t.endsOn;
}

/* The class's assessments in the year to date as of the active term's end; all of them when none is active. */
/**
 * @param {string} cid
 */
export function _scopedAssessments(cid) {
  var all = getAssessments(cid);
  if (!_activeTerm[cid]) return all;
  return all.filter(function (/** @type {CalcAssessment} */ a) {
    return assessmentInYearToDate(cid, a);
  });
}

/* Every assessment id the class has, whatever is in view. */
/**
 * @param {string} cid
 */
export function _everyAssessmentIds(cid) {
  return new Set(
    (getAssessments(cid) || []).map(function (/** @type {CalcAssessment} */ a) {
      return a.id;
    }),
  );
}

/* The reporting term before a report: the one before the active term, or
   with none active (the year so far) the last term that ended before
   today. null when there is none. */
/**
 * @returns {ReportTerm | null}
 * @param {string} cid
 */
export function previousReportTerm(cid) {
  var terms = typeof getReportingTerms === 'function' ? getReportingTerms(cid) : [];
  var active = _activeTerm[cid];
  // Set inside the callbacks below, so typed as a cast (see latest in assessmentCellValue).
  var prev = /** @type {ReportTerm | null} */ (null);
  if (active) {
    terms.forEach(function (/** @type {ReportTerm} */ t) {
      if (Number(t.ordinal) < active.ordinal && (!prev || Number(t.ordinal) > Number(prev.ordinal))) prev = t;
    });
    return prev;
  }
  var today = typeof courseToday === 'function' ? courseToday(cid) : '';
  if (!today) return null;
  terms.forEach(function (/** @type {ReportTerm} */ t) {
    var end = t.ends_on || t.endsOn;
    if (end && end < today && (!prev || Number(t.ordinal) > Number(prev.ordinal))) prev = t;
  });
  return prev;
}

/* Read something with the class's grades as of another report (an ordinal,
   or null for the year so far), and put the report in view back after. */
/**
 * @param {string} cid
 * @param {number | string | null | undefined} ordinal
 * @param {() => any} read
 */
export function readAsOfTerm(cid, ordinal, read) {
  var was = _activeTerm[cid] ? _activeTerm[cid].ordinal : null;
  try {
    setActiveTerm(cid, ordinal);
    return read();
  } finally {
    setActiveTerm(cid, was);
  }
}

/**
 * Put a set of proficiency caches in and give back the set that was in, both in the order below. With no set,
 * thirteen empty caches go in: that is clearProfCache. teacher/calc-scale.js swaps a draft scale's empty caches in
 * with it and the saved ones back after, so no file but this one sets a cache.
 * @param {Array<Record<string, any>>} [caches]
 * @returns {Array<Record<string, any>>}
 */
export function _swapProfCaches(caches) {
  const was = [
    _tagScoresCache,
    _criterionIndexCache,
    _tagProfCache,
    _awCache,
    _assessMapCache,
    _sectionByIdCache,
    _assessmentOverallCache,
    _categoryAvgCache,
    _courseLetterCache,
    _pieceIndexCache,
    _pieceRankCache,
    _orderedEntriesCache,
    _countedScoresCache,
  ];
  const next = caches || was.map(() => ({}));
  // A set goes back in at the version it was filled at, so one filled before a change is thrown away at its next read.
  _filledAt.set(was, _cachesAtVersion);
  _cachesAtVersion = caches ? (_filledAt.get(caches) ?? -1) : _gradeDataVersion;
  _tagScoresCache = next[0];
  _criterionIndexCache = next[1];
  _tagProfCache = next[2];
  _awCache = next[3];
  _assessMapCache = next[4];
  _sectionByIdCache = next[5];
  _assessmentOverallCache = next[6];
  _categoryAvgCache = next[7];
  _courseLetterCache = next[8];
  _pieceIndexCache = next[9];
  _pieceRankCache = next[10];
  _orderedEntriesCache = next[11];
  _countedScoresCache = next[12];
  return was;
}

/* The version of the grade data. Every change to what a grade is worked out from (the data layer's one write path,
   shared/data.js) raises it through bumpGradeData; the first cache read after that throws every cache away. So no
   screen needs to remember clearProfCache: a cache can only be read at the version it was filled at. */
let _gradeDataVersion = 0;
let _cachesAtVersion = 0;
/** @type {WeakMap<object, number>} The version each swapped-out set of caches was filled at. */
const _filledAt = new WeakMap();

/** Say the grade data changed. Called by the data layer on every write, load and re-key of grade data. */
export function bumpGradeData() {
  _gradeDataVersion++;
}

/** Throw the caches away when the grade data has changed since they were filled. Runs at the head of every cache key. */
function _freshCaches() {
  if (_cachesAtVersion === _gradeDataVersion) return;
  _swapProfCaches();
}

/** Clear all proficiency caches now. The data layer's writes do this by version; kept for tests and the few callers outside it. */
export function clearProfCache() {
  _swapProfCaches();
}

/**
 * Get or build assessment weights map for a course.
 * @param {string} cid
 */
export function _getAW(cid) {
  var key = _ck(cid);
  if (_awCache[key]) return _awCache[key];
  var assessments = _scopedAssessments(cid);
  /** @type {Record<string, number>} */
  var aw = {};
  assessments.forEach(function (/** @type {CalcAssessment} */ a) {
    aw[a.id] = getAssessmentWeight(a);
  });
  _awCache[key] = aw;
  return aw;
}

/** Get or build a Map<assessmentId, assessment> for O(1) lookups instead of O(n) find().
 * Holds only the assessments in scope (the year to date as of the active term), so an id missing here is out of scope.
 * @param {string} cid
 */
export function _getAssessMap(cid) {
  var key = _ck(cid);
  if (_assessMapCache[key]) return _assessMapCache[key];
  var m = new Map(
    _scopedAssessments(cid).map(function (/** @type {CalcAssessment} */ a) {
      return [a.id, a];
    }),
  );
  _assessMapCache[key] = m;
  return m;
}

/**
 * Get a section by id using a cached Map — avoids repeated getSections().find() in hot loops.
 * @param {string} cid
 * @param {string} sectionId
 */
export function _getSectionById(cid, sectionId) {
  _freshCaches();
  if (!_sectionByIdCache[cid]) {
    _sectionByIdCache[cid] = new Map(
      getSections(cid).map(function (/** @type {CalcSection} */ s) {
        return [s.id, s];
      }),
    );
  }
  return _sectionByIdCache[cid].get(sectionId);
}

/* ── What each piece of work measures ─────────────────────────────
   Built once per class and thrown away by clearProfCache. For each piece:

   keys: what it measures now, as its score keys (scoreTagIds, the list the
   gradebook cell is drawn from): on competency work the competencies linked
   to it that are still on the class; on rubric work the criteria of the
   rubric it has now; on points and Complete/Incomplete work its linked
   competencies; and the one Overall key when it has none of these.
   fed: on rubric work, the competencies its rubric's criteria feed. */
/**
 * @param {string} cid
 */
export function _pieceIndex(cid) {
  _freshCaches();
  if (_pieceIndexCache[cid]) return _pieceIndexCache[cid];
  var pieces = new Map();
  (getAssessments(cid) || []).filter(Boolean).forEach(function (/** @type {CalcAssessment} */ a) {
    var rubric = _assessmentRubric(cid, a);
    /** @type {Record<string, boolean> | null} */
    var fed = null;
    ((rubric && rubric.criteria) || []).forEach(function (/** @type {CalcRubric} */ c) {
      ((c && c.id && c.tagIds) || []).forEach(function (/** @type {string} */ t) {
        (fed = fed || {})[t] = true;
      });
    });
    pieces.set(a.id, { keys: scoreTagIds(a, cid), fed: fed });
  });
  _pieceIndexCache[cid] = pieces;
  return pieces;
}

/* Only what a piece measures now counts (Colin, 2026-11-09: "Yes, count
   nowhere"). A level left under a competency that has since been taken off
   the piece, under a criterion of a rubric the piece no longer has, or under
   a competency when the piece now has a rubric, counts nowhere, in either
   set of scores. The entry itself stays in the data, so putting the
   competency or the rubric back brings its level back. A piece that is no
   longer in the class has no say: its scores are left as they were.

   One case counts although the key is not the piece's own: on rubric work,
   a level under a competency one of the rubric's criteria feeds. That is a
   level from before the piece had the rubric. The data layer moves it onto
   the criterion the next time it reads the scores afresh (a reload), and it
   counts then; counting it here too keeps a competency's level from changing
   across a reload with no edit. */
/**
 * @param {string} cid
 * @param {string} assessmentId
 * @param {string} key
 */
export function _pieceMeasures(cid, assessmentId, key) {
  var piece = _pieceIndex(cid).get(assessmentId);
  if (!piece) return true;
  // 'overall', and '' in scores loaded before the Overall key had a name.
  if (isUnlinkedTag(key)) return isUnlinkedTag(piece.keys[0]);
  return piece.keys.indexOf(key) >= 0 || !!(piece.fed && piece.fed[key]);
}

/* ── The order same-date work counts in ───────────────────────────
   Colin, 2026-11-10: "The one made later." Two pieces of work on one
   competency with the same date count in the order they were made: the one
   made earlier first, the one made later later, so it is the "most recent".
   Never the order they were graded in, never the order the Assignments page
   lists them in (a drag, a folder), never where they sit in a stored list.

   It is decided in one place, _sameDatePieceOrder(x, y), given two pieces
   as _pieceOrderFacts describes them. It returns < 0 when x counts first:
     id      the piece's id
     made    when the piece was made, in milliseconds (_pieceMadeAt), or null
             when that is not known
     here    true when that time is this device's: the piece was made here
             and the class has not been loaded since
     stored  the piece's place in the class's stored list of work
   A piece whose time is not known counts before one whose time is.

   Pieces made in the same millisecond, and pieces whose time is not known,
   are a tie, and a tie never falls to anything that changes while nothing
   is graded:
   - two loaded pieces: by id. The same on every device and after every
     reload, though not the order they were made in.
   - two pieces made here: by their place in the stored list. A new piece
     goes on the end of that list, so this is the order they were made in,
     and neither a drag nor a save moves it. Not by id: a piece made here
     has a local id until its save lands and the server's id after, and the
     order must not change at that moment.
   - one of each: the loaded piece first.

   Where `made` comes from:
   - a piece loaded from the server: its created_at, the server's clock,
     once the class bundle sends it (it is sent to the microsecond and read
     here to the millisecond). A bundle that does not send it leaves a
     loaded piece with no time known.
   - a piece made on this device and not loaded since: assessment.created,
     this device's clock, to the millisecond. At the next load the server's
     copy, with the server's time and id, takes its place. */
/**
 * @param {{ made: number | null, here?: boolean, stored: number, id: string }} x
 * @param {{ made: number | null, here?: boolean, stored: number, id: string }} y
 */
export function _sameDatePieceOrder(x, y) {
  var a = x.made == null ? -Infinity : x.made;
  var b = y.made == null ? -Infinity : y.made;
  if (a !== b) return a < b ? -1 : 1;
  if (!x.here !== !y.here) return x.here ? 1 : -1;
  if (x.here) return x.stored - y.stored;
  return _cmpText(x.id, y.id);
}

/**
 * @param {string | null | undefined} a
 * @param {string | null | undefined} b
 */
export function _cmpText(a, b) {
  a = String(a == null ? '' : a);
  b = String(b == null ? '' : b);
  return a < b ? -1 : a > b ? 1 : 0;
}

/* When this device made a piece of work, in milliseconds since 1970, or
   null for a piece it did not make (or has loaded since): the loader gives
   a loaded piece no `created`. */
/**
 * @param {CalcAssessment} assessment
 */
export function _pieceMadeHereAt(assessment) {
  var t = Date.parse((assessment && assessment.created) || '');
  return isFinite(t) ? t : null;
}

/* When a piece of work was made, in milliseconds since 1970, or null: this
   device's `created` when the piece was made here and not loaded since,
   else the server's created_at. The device's time is read first because a
   piece has both only when it was duplicated here from a loaded piece: the
   copy carries its original's created_at, which is not when the copy was
   made. */
/**
 * @param {CalcAssessment} assessment
 */
export function _pieceMadeAt(assessment) {
  var here = _pieceMadeHereAt(assessment);
  if (here != null) return here;
  var t = Date.parse((assessment && assessment.created_at) || '');
  return isFinite(t) ? t : null;
}

/* What _sameDatePieceOrder is told about each piece of work in the class. */
/**
 * @param {string} cid
 */
export function _pieceOrderFacts(cid) {
  /** @type {any[]} */
  var facts = [];
  (getAssessments(cid) || []).forEach(function (/** @type {CalcAssessment} */ a, /** @type {number} */ stored) {
    if (a) facts.push({ id: a.id, made: _pieceMadeAt(a), here: _pieceMadeHereAt(a) != null, stored: stored });
  });
  return facts;
}

/* Each piece's place among the class's pieces by _sameDatePieceOrder,
   worked out once per class. */
/**
 * @param {string} cid
 */
export function _pieceRank(cid) {
  _freshCaches();
  if (_pieceRankCache[cid]) return _pieceRankCache[cid];
  var rank = new Map();
  _pieceOrderFacts(cid)
    .sort(_sameDatePieceOrder)
    .forEach(function (x, n) {
      rank.set(x.id, n);
    });
  _pieceRankCache[cid] = rank;
  return rank;
}

/** Which of two pieces of work in the class counts first when they share a
 * date (_sameDatePieceOrder): < 0 when `idA` does, > 0 when `idB` does. For
 * a screen that lists or picks among same-date work, so it reads the same
 * order the grades do. A piece that is not in the class comes last.
 * @param {string | null | undefined} cid
 * @param {string} idA
 * @param {string} idB
 */
export function samePieceDateOrder(cid, idA, idB) {
  var rank = _pieceRank(/** @type {string} */ (cid));
  var ra = rank.get(idA);
  var rb = rank.get(idB);
  if (ra == null && rb == null) return _cmpText(idA, idB);
  if (ra == null) return 1;
  if (rb == null) return -1;
  return ra - rb;
}

/* The order evidence counts in: by date; work with the same date by
   _pieceRank; and the scores of one piece in the order the piece lists what
   it measures (its competencies, or its rubric's criteria). Never by where
   an entry sits in the student's score list: re-entering a score moves it to
   the end of that list, and Most Recent, Mode's tie and Decaying Average
   must not move with it. Two entries under the same key of one piece are
   one score stored twice; they keep the order given. */
/**
 * @param {string} cid
 */
export function _evidenceCompare(cid) {
  var pieces = _pieceIndex(cid);
  /**
   * @param {CalcEntry} entry
   */
  function place(entry) {
    var piece = pieces.get(entry.assessmentId);
    var keys = (piece && piece.keys) || [];
    var at = keys.indexOf(entry.criterionId || entry.tagId);
    return at < 0 ? keys.length : at;
  }
  return function (/** @type {CalcEntry} */ a, /** @type {CalcEntry} */ b) {
    var byDate = (a.date || '').localeCompare(b.date || '');
    if (byDate) return byDate;
    // A piece no longer in the class sorts after those that are, by its id.
    if (a.assessmentId !== b.assessmentId) return samePieceDateOrder(cid, a.assessmentId, b.assessmentId);
    return place(a) - place(b) || _cmpText(a.criterionId || a.tagId, b.criterionId || b.tagId);
  };
}

/* One student's score entries from the set of scores in use, with entries
   that share a date put in the order they count in (_evidenceCompare).
   Only same-date entries change places, and only among themselves: every
   other entry stays where it is stored. So anything that reads entries
   and then orders them by date (as the calculations here do, and the
   screens that list evidence) gets same-date work in counting order,
   whatever order it was graded or stored in. A class with no two pieces
   on one date keeps every level and every order across pieces; the one
   thing that can change places there is the entries of a single piece (its
   levels share its date), when they are stored apart and not in the order
   the piece lists them. */
/**
 * @param {string} cid
 * @param {string} studentId
 */
export function _orderedEntries(cid, studentId) {
  var key = _ck(cid) + ':' + studentId;
  if (_orderedEntriesCache[key]) return _orderedEntriesCache[key];
  var ordered = (_scoreRead.scores(cid)[studentId] || []).slice();
  /** @type {Record<string, any>} */
  var placesByDate = {};
  ordered.forEach(function (/** @type {CalcEntry} */ e, /** @type {number} */ i) {
    var d = e.date || '';
    (placesByDate[d] = placesByDate[d] || []).push(i);
  });
  var compare = _evidenceCompare(cid);
  Object.keys(placesByDate).forEach(function (d) {
    var places = placesByDate[d];
    if (places.length < 2) return;
    var group = places
      .map(function (/** @type {number} */ i) {
        return ordered[i];
      })
      .sort(compare);
    places.forEach(function (/** @type {number} */ i, /** @type {number} */ n) {
      ordered[i] = group[n];
    });
  });
  _orderedEntriesCache[key] = ordered;
  return ordered;
}

/* An Overall level counts only when it stands alone: the student's grade on
   the piece holds no level under a competency or criterion. Beside such
   levels (left from when the piece measured them) the server gives the
   student nothing, and a reload does not load the Overall level at all, so
   it is not counted here either. `entries` may hold other pieces' too. */
/**
 * @param {CalcEntry[] | null | undefined} entries
 * @param {string} assessmentId
 */
export function _overallStandsAlone(entries, assessmentId) {
  return !(entries || []).some(function (e) {
    return e && e.assessmentId === assessmentId && !isUnlinkedTag(e.tagId) && Number(e.score) > 0;
  });
}

/**
 * @param {CalcEntry} e
 */
export function _holdsPoints(e) {
  return e.score != null && e.score !== '';
}

/* The one entry that holds a points or Complete/Incomplete piece's score.
   Such a piece has one score, kept under a competency it lists (this device
   keeps it under each; a reload under the first) or under the Overall key.
   So, of the student's entries on the piece that `holds` passes:
   - one under a key the piece lists comes first, in the piece's order;
   - then one under the Overall key;
   - then one under any other key that is not a rubric criterion's (a score
     from before the piece was moved off a competency), the first by key;
   - an entry under a rubric criterion is never the score: it is a level
     left from before the piece was switched from its rubric.
   Which entry is found does not depend on the order they are stored in. Two
   under the same key are one score stored twice; the first is taken.
   `piece` is the assessment. Given only its id, the first entry is taken,
   as the data layer's own reader takes it. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {CalcAssessment | string} piece
 * @param {((e: CalcEntry) => boolean) | null | undefined} [holds]
 */
export function _pieceScoreEntry(cid, sid, piece, holds) {
  var entries = _scoreRead.scores(cid)[sid] || [];
  var id = piece && typeof piece === 'object' ? piece.id : piece;
  /** @type {string[] | null} */
  var keys = piece && typeof piece === 'object' ? scoreTagIds(piece, cid) : null;
  /** @type {Score | null} */
  var best = null;
  var bestAt = Infinity;
  for (var i = 0; i < entries.length; i++) {
    var e = entries[i];
    if (e.assessmentId !== id || (holds && !holds(e))) continue;
    var at = 0;
    if (keys) {
      at = isUnlinkedTag(e.tagId) && isUnlinkedTag(keys[0]) ? 0 : keys.indexOf(e.tagId);
      if (at < 0) {
        if (isUnlinkedTag(e.tagId)) at = keys.length;
        else if (_criterionIndex(cid)[e.tagId]) continue;
        else at = keys.length + 1;
      }
    }
    // Past at < bestAt, best is set. keys is null only when at is 0, and the loop stops at the first 0.
    if (
      at < bestAt ||
      (at === bestAt &&
        at > /** @type {string[]} */ (keys).length &&
        String(e.tagId) < String(/** @type {Score} */ (best).tagId))
    ) {
      best = e;
      bestAt = at;
    }
    if (at === 0) break;
  }
  return best;
}

/* A student's own total on a points piece (Colin, Dec 5: "that student, yes, has a different total than the rest of
   the class"): the total their score is out of when a question doesn't count for them, or null when it is the
   piece's. Only a points piece (not Complete/Incomplete) with a score entered has one. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {CalcAssessment} assessment
 */
export function pointsOwnTotal(cid, sid, assessment) {
  if (!assessment || !isPointsScored(assessment) || isCompletionScored(assessment)) return null;
  var entry = _pieceScoreEntry(cid, sid, assessment, _holdsPoints);
  return _ownOutOf(entry);
}

// An entry's own total, when it is a number above 0; null otherwise.
/**
 * @param {CalcEntry | null | undefined} entry
 */
export function _ownOutOf(entry) {
  var n = entry && entry.outOf != null && entry.outOf !== '' ? Number(entry.outOf) : NaN;
  return isFinite(n) && n > 0 ? n : null;
}

/* The total a student's points score is out of: their own total when they have one, else the piece's; 0 with none. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {CalcAssessment} assessment
 */
export function pointsPossibleFor(cid, sid, assessment) {
  return pointsOwnTotal(cid, sid, assessment) || pieceTotal(assessment);
}

/* A points piece's total for everyone, 12 for a 13-point quiz with a 1-point question dropped (decision 8 of
   docs/decisions/2026-12-05-quiz-grading-math.md); maxPoints never changes. quizDroppedPoints: shared/quiz-piece.js. */
export function pieceTotal(/** @type {any} */ a) {
  const max = isCompletionScored(a) ? COMPLETE_MAX_POINTS : Number(a && a.maxPoints) || 0;
  const off = isCompletionScored(a) ? 0 : Number(a && a.quizDroppedPoints) || 0;
  return off > 0 && off < max ? _onPaper(max - off) : max;
}

/** Convert a raw point score to a proficiency level using percentage boundaries.
 * @param {number} rawScore - Raw points earned
 * @param {number} maxPoints - Maximum possible points
 * @param {Object} [scale] - Grading scale with boundaries array
 * @param {Array<{min: number, proficiency: number}>} [scale.boundaries] - Percentage boundaries sorted descending
 * @returns {number} Proficiency level (0-4)
 */
export function pointsToProf(rawScore, maxPoints, scale) {
  if (!maxPoints || maxPoints <= 0) return 0;
  // On paper, so 14.5 / 25 is 58%, not 57.99999999999999%.
  const pct = _onPaper((rawScore / maxPoints) * 100);
  // Highest start first, however the table was saved.
  const boundaries = ((scale && scale.boundaries) || DEFAULT_GRADING_SCALE.boundaries)
    .slice()
    .sort((a, b) => b.min - a.min);
  for (let i = 0; i < boundaries.length; i++) {
    if (pct >= boundaries[i].min) return boundaries[i].proficiency;
  }
  return 1;
}

/* A quiz's sums, on paper, and a question's points as a number. */
/** @param {any[]} l @param {(x: any) => number} f */
export const _quizSum = (l, f) => l.reduce((n, x) => _onPaper(n + f(x)), 0);
/** @param {any} q */
export const _quizWorth = q => (quizByLevel(q) && QUIZ_LEVEL_RULES.noPoints ? 0 : Number(q.points) || 0);

/* Text Assessed by Level (slice T8; docs/decisions/2026-12-08-quiz-text-by-level.md). Each rule Colin reviews is one
   name here, so it changes in one place:
   noPoints     a level-assessed question is worth no points: never in a quiz's earned, possible, score or own total.
   pointsFloor  a competency's points questions add one piece of evidence (the level their percent reaches on the
                table) only from this many (the plan's decision 4); fewer add none.
   mixed        'average': the suggestion is the average of the pieces, levels and points; 'by_hand': a competency with
                both suggests nothing and the teacher sets it (state by_hand).
   blank        a level-assessed question left blank gives no evidence (null), or this level (1 for Emerging).
   offered      By Level is offered on Competencies scoring only, and not in a Letter class (quizLevelOffered).
   The average rounds to a whole level, a half up (quizLevelAverage); one level-assessed question is enough. */
export const QUIZ_LEVEL_RULES = Object.freeze({
  noPoints: true,
  pointsFloor: 3,
  /** @type {'average' | 'by_hand'} */
  mixed: 'average',
  /** @type {number | null} */
  blank: null,
  offered: { scoring: ['competencies'], notIn: ['letter'] },
});
/** A Text question assessed by level: four descriptors (body.levels, 2026120506). @param {any} q */
export function quizByLevel(q) {
  return !!q && q.kind === 'text' && !!q.body && Array.isArray(q.body.levels) && q.body.levels.length === 4;
}
/** Whether By Level is offered: the piece's scoring ('competencies', 'points', ...) and the class's grading style
   (courseGradeMode). @param {string} scoring @param {string} gradeMode */
export function quizLevelOffered(scoring, gradeMode) {
  const o = QUIZ_LEVEL_RULES.offered;
  return o.scoring.indexOf(scoring) >= 0 && o.notIn.indexOf(gradeMode) < 0;
}
/** Whole levels averaged to a whole level, a half up, on paper: [3, 2] is 3, [2, 2, 3] is 2. 0 with none.
   @param {number[]} levels */
export function quizLevelAverage(levels) {
  if (!levels.length) return 0;
  return Math.floor(_onPaper(levels.reduce((n, x) => n + x, 0) / levels.length) + 0.5);
}
/** A level-assessed answer's mark: its level once the teacher gave one (result level, earned 0), waiting until then,
   and a blank one as the blank rule says. @param {any} a the answer, or none */
export function _quizMarkLevel(a) {
  const blank = _quizBlank(a);
  const lv = blank ? QUIZ_LEVEL_RULES.blank : Number(a.given_level) || null;
  if (lv && lv >= 1 && lv <= 4) return { earned: 0, result: 'level', level: lv };
  return { earned: 0, result: blank ? 'wrong' : 'waiting' };
}
/** A competency with level-assessed questions (lv): its pieces of evidence are each one's level, and its points
   questions' level when there are QUIZ_LEVEL_RULES.pointsFloor of them; the suggestion is their average. It waits
   while any of its questions waits. Sets c.state, c.level, c.levels (each given level) and c.fromPoints (whether the
   points questions are a piece), which quizCompetencyEvidence reads.
   @param {any} c @param {any[]} mine its points questions @param {any[]} lv @param {any} s @param {any} [scale] */
export function _quizCompetencyByLevel(c, mine, lv, s, scale) {
  const counted = s.counted;
  const marks = counted ? mine.concat(lv).map(q => counted.questions[q.id]) : [];
  c.questions = mine.length + lv.length;
  c.levels = marks.filter(m => m.result === 'level').map(m => m.level);
  const pieces = c.levels.slice();
  const fromPoints = mine.length >= QUIZ_LEVEL_RULES.pointsFloor && c.possible > 0;
  c.fromPoints = fromPoints;
  if (fromPoints) pieces.push(pointsToProf(c.earned, c.possible, scale));
  const waits = s.held || marks.some(m => m.result === 'waiting');
  const byHand = QUIZ_LEVEL_RULES.mixed === 'by_hand' && mine.length > 0;
  c.state = !s.last ? 'not_sent' : waits ? 'waiting' : byHand ? 'by_hand' : pieces.length ? 'level' : 'too_few';
  c.level = c.state === 'level' ? quizLevelAverage(pieces) : 0;
  return c;
}
/** What a competency's suggestion is made of, for the card to show beside it: its points earned of possible, when
   they are a piece, and each level given (T8). A competency with no level-assessed question is its points alone, as
   before; one whose only evidence is levels has no points. @param {any} c one of quizSuggestions' competencies
   @returns {{ points: { earned: number, possible: number } | null, levels: number[] }} */
export function quizCompetencyEvidence(c) {
  if (!c.levels) return { points: { earned: c.earned, possible: c.possible }, levels: [] };
  return { points: c.fromPoints ? { earned: c.earned, possible: c.possible } : null, levels: c.levels.slice() };
}
/** What a quiz's questions dropped for everyone are worth: get_class_bundle's quiz_dropped_points. @param {any[]} qs */
export function quizDroppedPoints(qs) {
  const out = (qs || []).filter(q => q && !q.archived_at && q.for_everyone === 'dropped');
  return _quizSum(out, _quizWorth);
}
/** An answer's mark from its points: right at what the question is worth, partly above 0, wrong at 0, none waits. */
export function quizResult(/** @type {number | null} */ earned, /** @type {number} */ worth) {
  return earned == null ? 'waiting' : earned >= worth ? 'right' : earned > 0 ? 'partly' : 'wrong';
}
/** Points a teacher gives an answer: to the nearest half point, from 0 to what the question is worth. */
export function quizGivenPoints(/** @type {number} */ n, /** @type {any} */ worth) {
  return Math.min(Number(worth) || 0, Math.max(0, Math.round(n * 2) / 2));
}

/** A Short Answer as its key's Spelling switches read it (2026120506): capitals, extra spaces (each run one space,
   the ends trimmed by quizAnswerText) and accents ignored when they say so. @param {string} s @param {any} rules */
export function quizSpelled(s, rules) {
  let x = String(s).normalize('NFC');
  if (rules.ignore_spaces) x = quizAnswerText(x.replace(/\s+/g, ' '));
  if (rules.ignore_caps) x = x.toLowerCase();
  if (rules.ignore_accents) x = x.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return x;
}

/** Fill in the Blanks (2026120506): of its blanks, how many the answer fills with one of that blank's answers, as the
   key's Spelling reads them, out of how many it has, and the ids of those it does. An answer the teacher counted as
   right (the key's accepted answers, each a whole answer) fills every blank when each blank reads as that one's, an
   empty blank as empty. @param {any} q @param {any} ans @param {any} k
   @returns {{ right: number, of: number, ids: string[] }} */
export function quizBlanksRight(q, ans, k) {
  const parts = /** @type {any[]} */ ((q.body && q.body.parts) || []);
  const ids = parts.filter(p => p && p.id).map(p => String(p.id));
  const said = ans && typeof ans === 'object' && !Array.isArray(ans) ? ans : {};
  const sp = (/** @type {unknown} */ w) => (typeof w === 'string' ? quizSpelled(w, k.rules || {}) : '');
  const want = (/** @type {string} */ id) => /** @type {unknown[]} */ ([]).concat((k.answer || {})[id] || []);
  const fits = (/** @type {string} */ id) => !!sp(said[id]) && want(id).some(w => sp(w) === sp(said[id]));
  const all = (/** @type {any} */ x) => ids.every(id => sp(said[id]) === sp((x || {})[id]));
  const got = (Array.isArray(k.accepted) ? k.accepted : []).some(all) ? ids : ids.filter(fits);
  return { right: got.length, of: ids.length, ids: got };
}

/** Matching (2026120506): of its items, how many the answer matches as the key does, out of how many it has, and their
   ids. An Extra Match is never an item's, so it is never right. An answer the teacher counted as right (one of the
   key's accepted answers) matches every item when it is that answer exactly. @param {any} q @param {any} ans
   @param {any} k @returns {{ right: number, of: number, ids: string[] }} */
export function quizMatchRight(q, ans, k) {
  const ids = /** @type {string[]} */ (((q.body && q.body.items) || []).map((/** @type {any} */ x) => String(x.id)));
  const said = ans && typeof ans === 'object' && !Array.isArray(ans) ? ans : {};
  const same = (/** @type {any} */ x, /** @type {string} */ id) => !!said[id] && said[id] === (x || {})[id];
  const all = (/** @type {any} */ x) => ids.every(id => same(x, id) || (!said[id] && !(x || {})[id]));
  const got = (Array.isArray(k.accepted) ? k.accepted : []).some(all) ? ids : ids.filter(id => same(k.answer, id));
  return { right: got.length, of: ids.length, ids: got };
}

/** Ordering (2026120506): of the right order's neighbouring pairs (each item and the one just after it in the key), how
   many the answer also has next to each other, in that order, out of how many there are (one fewer than the items).
   Only the right order has them all. An answer the teacher counted as right (one of the key's accepted answers) has
   them all when it is that order exactly. With the ids of the items whose right neighbour follows them.
   @param {any} q @param {any} ans @param {any} k @returns {{ right: number, of: number, ids: string[] }} */
export function quizOrderRight(q, ans, k) {
  const key = /** @type {string[]} */ (Array.isArray(k.answer) ? k.answer.map(String) : []);
  const said = /** @type {unknown[]} */ (Array.isArray(ans) ? ans : []);
  const firsts = key.slice(0, -1);
  const same = (/** @type {any} */ x) =>
    Array.isArray(x) && x.length === said.length && x.every((id, i) => id === said[i]);
  const next = (/** @type {string} */ id, /** @type {number} */ i) =>
    said.indexOf(id) >= 0 && said[said.indexOf(id) + 1] === key[i + 1];
  const got = said.length && (Array.isArray(k.accepted) ? k.accepted : []).some(same) ? firsts : firsts.filter(next);
  return { right: got.length, of: firsts.length, ids: got };
}

/** Number With a Unit (2026120506; a number question with a body): right, wrong or waiting. The answer, typed as text
   (shared/quiz-number.js reads it) or a number, is right when its number is the key's within the tolerance, as a plain
   Number's is, or exactly one of the key's accepted answers (with Unit Required, typed with the same unit). With Unit
   Required, a right number must be typed with the key's unit (capitals, spaces and a closing full stop ignored); one
   with no unit or another unit is Wrong or waits To Assess, as Missing Unit says. Without it the unit is not marked.
   An answer that is not a number the question takes is wrong. @param {any} q @param {any} ans @param {any} k */
export function quizNumberResult(q, ans, k) {
  const read = (/** @type {any} */ x) =>
    typeof x === 'number' ? (isFinite(x) ? { value: x, unit: '' } : null) : quizNumberRead(x, q.body);
  const said = read(ans);
  const rules = k.rules || {};
  const unit = rules.unit_required === true && !!q.body.unit;
  const sameUnit = (/** @type {string} */ u) => !unit || quizNumberUnit(u) === quizNumberUnit(said && said.unit);
  const near = (/** @type {number} */ want, /** @type {number} */ within) =>
    !!said && _onPaper(Math.abs(said.value - want)) <= _onPaper(within);
  const counted = (Array.isArray(k.accepted) ? k.accepted : []).some((/** @type {any} */ x) => {
    const w = read(x);
    return !!w && near(w.value, 0) && sameUnit(w.unit);
  });
  if (counted) return 'right';
  if (typeof k.answer !== 'number' || !near(k.answer, Number(k.tolerance) || 0)) return 'wrong';
  return sameUnit(q.body.unit) ? 'right' : rules.missing_unit === 'assess' ? 'waiting' : 'wrong';
}

/** Right: a Choice's exact set of choices, the True or False, a Number within the tolerance, ends in, on paper, a
   Short Answer spelled as one of its accepted answers; or one of the key's accepted answers (2026120501), that
   answer exactly (a Short Answer's by its Spelling).
   @param {any} q @param {any} ans @param {any} k */
export function _quizRightAnswer(q, ans, k) {
  const sorted = (/** @type {any} */ x) => (Array.isArray(x) ? JSON.stringify(x.slice().sort()) : null);
  const same = (/** @type {any} */ want, /** @type {number} */ within) => {
    if (q.kind === 'choice') return sorted(ans) !== null && sorted(ans) === sorted(want);
    if (q.kind === 'short') {
      const typed = typeof ans === 'string' ? quizSpelled(ans, k.rules || {}) : null;
      return (Array.isArray(want) ? want : [want]).some(w => quizSpelled(w, k.rules || {}) === typed);
    }
    if (q.kind === 'true_false') return typeof ans === 'boolean' && ans === want;
    if (q.kind !== 'number' || typeof ans !== 'number' || typeof want !== 'number') return false;
    return _onPaper(Math.abs(ans - want)) <= _onPaper(within);
  };
  const accepted = /** @type {any[]} */ (Array.isArray(k.accepted) ? k.accepted : []);
  return same(k.answer, Number(k.tolerance) || 0) || accepted.some(x => same(x, 0));
}

/** One answer's mark, { earned, result }. The first that applies (the Quiz Answers Board, Overrides; G2 of
   docs/plans/quiz-board-build-plan.md): the question Dropped for everyone, or Doesn't Count for this student
   (result out: earns 0 and is out of the student's possible); Change Points for this student, or Count As Right
   (full points); Give Everyone Full Points; on a Text question the points given by hand (mark_quiz_answer), then
   Points for This Answer (the answer's group); on any other kind Points for This Answer, then the key and its
   accepted answers. No answer earns 0, and a Text answer with no points waits. A Short Answer is a Text one once
   given points by hand; one the key does not take waits too, unless its Other Answers are Wrong. Fill in the Blanks
   earns its points shared equally among its blanks, for each one right (quizBlanksRight); a blank the key does not
   take, or left empty, earns nothing. Matching shares its points among its items in the same way, for each one
   matched right (quizMatchRight), when its Scoring is Each Pair; All or Nothing earns them only with every item
   right. Ordering shares its points among the right order's neighbouring pairs, for each one the answer keeps
   (quizOrderRight), when its Scoring is Partial Credit; All or Nothing earns them only in the right order. A Number
   With a Unit is marked by quizNumberResult, and one To Assess is given points by hand as a Short Answer is. Points
   never go above what the question is worth now.
   @param {any} q @param {any} a the answer, or none @param {any} v the teacher's review of it, or none @param {any} k */
export function _quizMarkAnswer(q, a, v, k) {
  const worth = _quizWorth(q);
  const r = (/** @type {number} */ earned, /** @type {string} */ result) => ({ earned, result });
  const given = (/** @type {any} */ p) => {
    const e = Math.min(Number(p), worth);
    return r(e, quizResult(e, worth));
  };
  const why = v ? v.reason : null;
  if (q.for_everyone === 'dropped' || why === 'out') return r(0, 'out');
  // Text Assessed by Level: its level, never points; no points override applies to it.
  if (quizByLevel(q)) return _quizMarkLevel(a);
  if (why === 'changed' && v.points != null) return given(v.points);
  if (why === 'right' || q.for_everyone === 'full_points') return r(worth, 'right');
  if (['text', 'short', 'number'].indexOf(q.kind) >= 0 && a && a.given_points != null) return given(a.given_points);
  if (why === 'answer' && v.points != null) return given(v.points);
  if (!a) return r(0, 'wrong');
  if (q.kind === 'text') return r(0, 'waiting');
  const withUnit = q.kind === 'number' && q.body ? quizNumberResult(q, a.answer, k) : '';
  if (withUnit) return r(withUnit === 'right' ? worth : 0, withUnit);
  if (q.kind === 'blanks' || q.kind === 'match' || q.kind === 'order') {
    const right = q.kind === 'match' ? quizMatchRight : q.kind === 'order' ? quizOrderRight : quizBlanksRight;
    const b = right(q, a.answer, k);
    const share = (k.rules || {}).score === 'all' ? 0 : _onPaper((worth * b.right) / b.of);
    return given(!b.of ? 0 : b.right === b.of ? worth : share);
  }
  if (_quizRightAnswer(q, a.answer, k)) return r(worth, 'right');
  return q.kind === 'short' && (k.rules || {}).others !== 'wrong' ? r(0, 'waiting') : r(0, 'wrong');
}

/** Test an Answer: right, waiting or wrong, as a Short Answer's key marks it. @param {any} key @param {string} a */
export function quizShortResult(key, a) {
  return _quizMarkAnswer({ kind: 'short', points: 1 }, { answer: a }, null, key).result;
}

/* Corrections' Points Back (quiz.corrections, 2026120802): what share of the points a Not Right answer missed a right
   fix earns back. Corrections off (null) is none of these, and a fix then counts for nothing. */
export const QUIZ_POINTS_BACK = /** @type {Record<string, number>} */ ({ none: 0, half: 0.5, all: 1 });

/** Corrections (H3 of docs/plans/quiz-board-build-plan.md; docs/decisions/2026-12-08-quiz-corrections.md): an answer
   the student fixed after the quiz came back. A right fix (as an answer is marked; a Number With a Unit's Right by
   quizNumberResult) earns back None, Half or All of the points the answer missed: on a 2-point question marked Not
   Right, Half gives 1. A fix that is not right changes nothing. Only what the key marked can be fixed: never a Text
   answer or one given points by hand, one that does not count, one already full, one waiting to be assessed, Change
   Points or Count As Right for this student, or Full Points for Everyone, which stand as the teacher set them. The
   server offers a fix by the same rule (quiz_result's can_fix, 2026120802). Points back are on paper and never above
   what the question is worth. The mark, { earned, result }, and how the fix went, 'back' or 'not_right'; null when no
   fix applies.
   @param {any} q @param {any} mark @param {any} fix @param {any} a the answer @param {any} v @param {any} k @param {any} back */
export function _quizFixed(q, mark, fix, a, v, k, back) {
  const share = QUIZ_POINTS_BACK[back];
  const why = v ? v.reason : null;
  const worth = _quizWorth(q);
  if (!fix || share === undefined || q.kind === 'text' || why === 'changed' || why === 'right') return null;
  if (q.for_everyone === 'full_points' || mark.result === 'out' || mark.result === 'waiting') return null;
  if (!(mark.earned < worth) || (a && a.given_points != null)) return null;
  const right = q.kind === 'number' && q.body ? quizNumberResult(q, fix.answer, k) === 'right' : null;
  if (!(right === null ? _quizRightAnswer(q, fix.answer, k) : right)) return { mark: mark, how: 'not_right' };
  const earned = Math.min(worth, _onPaper(mark.earned + (worth - mark.earned) * share));
  return { mark: { earned, result: quizResult(earned, worth) }, how: 'back' };
}

/** An answer left blank: none, or nothing in it once trimmed by quizAnswerText. @param {any} a */
export function _quizBlank(a) {
  const x = a ? a.answer : null;
  return x == null || (typeof x === 'string' && !quizAnswerText(x)) || (Array.isArray(x) && !x.length);
}

/** One sent try, marked: each question's mark, and its earned, possible, waiting and blank answers, leaving out
   every question that does not count for this student. Complete/Incomplete marks no answer, so none waits. With
   Corrections on (back), a fix the student sent moves its answer's mark (_quizFixed), and `fixed` says how each went.
   @param {any[]} qs @param {any} key @param {any} t @param {boolean} complete @param {any} [back]
   @param {boolean} [levels] whether a level-assessed answer waits (not on Points scoring) */
export function _quizMarkTry(qs, key, t, complete, back, levels) {
  const by = /** @type {Record<string, any>} */ ({});
  const said = /** @type {Record<string, any>} */ ({});
  const got = /** @type {Record<string, any>} */ ({});
  const fixes = /** @type {Record<string, any>} */ ({});
  const fixed = /** @type {Record<string, string>} */ ({});
  (t.answers || []).forEach((/** @type {any} */ a) => (by[a.question_id] = a));
  (t.reviews || []).forEach((/** @type {any} */ v) => (said[v.question_id] = v));
  (t.fixes || []).forEach((/** @type {any} */ f) => (fixes[f.question_id] = f));
  qs.forEach(q => {
    const k = (key && key[q.id]) || q.key || {};
    got[q.id] = _quizMarkAnswer(q, by[q.id], said[q.id], k);
    const fix = _quizFixed(q, got[q.id], fixes[q.id], by[q.id], said[q.id], k, back);
    if (!fix) return;
    got[q.id] = fix.mark;
    fixed[q.id] = fix.how;
  });
  const live = qs.filter(q => got[q.id].result !== 'out');
  const m = /** @type {any} */ ({
    attempt_id: t.attempt_id,
    try: t.try,
    sent_at: t.sent_at,
    possible: _quizSum(live, _quizWorth),
    questions: got,
    fixed: fixed,
  });
  m.earned = _quizSum(live, q => got[q.id].earned);
  // A level-assessed answer waits only where levels count (Competencies scoring): on Points it holds no score.
  const waits = (/** @type {any} */ q) => got[q.id].result === 'waiting' && (levels || !quizByLevel(q));
  m.waiting = complete ? 0 : live.filter(waits).length;
  m.blank = live.filter(q => _quizBlank(by[q.id])).length;
  return m;
}

/** Competencies: each one's questions that count for this student give a whole level by the table, from three
   questions (decision 4); a 0-point question carries no evidence and counts toward none. Points and Complete/
   Incomplete: every competency reads the total's level. s is { counted, held, last, state, total, complete }.
   @param {any[]} qs @param {any} set @param {any} s @param {any} [scale] */
export function _quizCompetencies(qs, set, s, scale) {
  const counted = s.counted;
  const counts = (/** @type {any} */ q) =>
    counted ? counted.questions[q.id].result !== 'out' : q.for_everyone !== 'dropped';
  return (set.tagIds || []).map((/** @type {string} */ tagId) => {
    const mine = qs.filter(q => q.tag_id === tagId && _quizWorth(q) > 0 && counts(q));
    const earned = counted ? _quizSum(mine, q => counted.questions[q.id].earned) : 0;
    const c = { tagId, questions: mine.length, earned, possible: _quizSum(mine, _quizWorth), state: '', level: 0 };
    const lv = qs.filter(q => q.tag_id === tagId && quizByLevel(q) && counts(q));
    if (lv.length && set.scoring !== 'points' && !s.complete) return _quizCompetencyByLevel(c, mine, lv, s, scale);
    const waits = s.held || (!!counted && mine.some(q => counted.questions[q.id].result === 'waiting'));
    if (set.scoring === 'points' || s.complete) c.state = s.state === 'level' ? 'total' : s.state;
    else
      c.state = !s.last ? 'not_sent' : mine.length < 3 || !(c.possible > 0) ? 'too_few' : waits ? 'waiting' : 'level';
    c.level = c.state === 'total' ? s.total.level : c.state === 'level' ? pointsToProf(earned, c.possible, scale) : 0;
    return c;
  });
}

/** What Points or Complete/Incomplete scoring writes for the try that counts: score, and outOf, the student's own
   total (null for the piece's): the piece's total less the points that don't count for them, so 8 of their 9 is
   8 / 9 (Colin, Dec 5), never scaled back to the piece's. `of` is the total the suggested level reads against.
   @param {any} counted @param {boolean} complete @param {number} full what every question that is not dropped is worth @param {number} piece */
export function _quizScore(counted, complete, full, piece) {
  if (complete) return { score: counted.blank ? 0 : COMPLETE_MAX_POINTS, outOf: null, of: COMPLETE_MAX_POINTS };
  const own = counted.possible === full ? null : _onPaper(piece - (full - counted.possible));
  const outOf = own === null || own > 0 ? own : counted.possible;
  return { score: counted.earned, outOf, of: outOf || piece };
}

/** A quiz's suggestions for one student, by the plan's rules (docs/plans/quizzes-plan.md, "Grade math"; the
   overrides, docs/plans/quiz-board-build-plan.md, G2). Never a grade: only the quiz results screen reads them,
   nothing is written, and only Grader.confirmQuiz makes one a score. questions (list_quiz's active ones, each with
   its for_everyone), key (by question id, or each question's own, with its accepted answers), tries (the student's
   sent ones, list_quiz_tries, each with its reviews), settings { tries, counts, scoring (competencies, points or
   complete), tagIds, maxPoints (the piece's total for everyone, pieceTotal: a dropped question off), back (Corrections'
   Points Back, none, half or all, or none given when off: _quizFixed) }, scale (the
   class's Points to Proficiency table). score is what Points scoring writes, the points earned. outOf is the
   student's own total, written with it (score.out_of, 2026120502), or null when it is the piece's: when a question
   does not count for this student alone (Doesn't Count), their score is out of what still counts, 8 / 9 on a
   10-point quiz, never scaled back to 10 (Colin, Dec 5: docs/decisions/2026-12-05-quiz-grading-math.md). complete
   is Complete/Incomplete scoring's: Complete when the try that counts left no answer blank (Best: any sent try).
   @param {any[]} questions @param {any} key @param {any[]} tries @param {any} settings @param {any} [scale] */
export function quizSuggestions(questions, key, tries, settings, scale) {
  const qs = (questions || []).filter(q => q && q.id && !q.archived_at);
  const set = settings || {};
  // What every question but the dropped ones is worth.
  const possible = _onPaper(_quizSum(qs, _quizWorth) - quizDroppedPoints(qs));
  const complete = set.scoring === 'complete';
  const marks = (tries || [])
    .filter(t => t && t.sent_at)
    .sort((a, b) => a.try - b.try)
    .map(t => _quizMarkTry(qs, key, t, complete, set.back, set.scoring !== 'points'));
  // One whole try counts: the last sent (Latest, and a one-try quiz), or the higher total, the later on a tie (Best,
  // which waits while any try has a Text answer waiting). Complete/Incomplete: the last, or under Best the last
  // with no blank answer; it never waits.
  const mode = set.tries !== 1 && set.counts === 'best' ? 'best' : 'latest';
  const held = mode === 'best' && marks.length > 1 && marks.some(m => m.waiting);
  const last = marks[marks.length - 1];
  const best = () =>
    complete
      ? marks.filter(m => !m.blank).pop() || last
      : marks.reduce((b, m) =>
          _onPaper(m.earned / (m.possible || 1)) >= _onPaper(b.earned / (b.possible || 1)) ? m : b,
        );
  const counted = held || !last ? null : mode === 'latest' ? last : best();
  let state = !last ? 'not_sent' : !counted || counted.waiting ? 'waiting' : 'level';
  if (state === 'level' && !complete && !(counted.possible > 0)) state = 'none';
  const total = {
    earned: counted ? counted.earned : 0,
    possible: counted ? counted.possible : possible,
    state,
    level: 0,
  };
  // The piece's total for everyone, a dropped question off (calc.js pieceTotal), is +set.maxPoints.
  const own = state === 'level' ? _quizScore(counted, complete, possible, +set.maxPoints || possible) : null;
  const score = own ? own.score : null;
  if (own) total.level = pointsToProf(own.score, own.of, scale);
  const competencies = _quizCompetencies(qs, set, { counted, held, last, state, total, complete }, scale);
  const waiting = held ? _quizSum(marks, m => m.waiting) : counted ? counted.waiting : 0;
  // marked: what confirm_quiz stores for the try that counts, and what a returned student is shown.
  const marked = counted ? { earned: counted.earned, possible: counted.possible, questions: counted.questions } : null;
  return {
    mode,
    tries: marks,
    counted,
    waiting,
    total,
    competencies,
    marked,
    score,
    outOf: own ? own.outOf : null,
    complete: complete && score !== null ? score > 0 : null,
  };
}

/** Get the summative/formative category weights for a course.
 * @param {string} cid - Course ID
 * @returns {{summative: number, formative: number}} Category weight object
 */
export function getCategoryWeights(cid) {
  const cc = getCourseConfig(cid);
  return cc.categoryWeights || { summative: 1.0, formative: 0.0 };
}
/** Get an assessment's Factor, as in Schoology: it counts that many times.
 * Its points earned and possible are multiplied in the course % (6 points at
 * 4x count as 24), and its scores count that many times toward competency
 * proficiency and level averages. Any kind of scoring can have one.
 * @param {CalcAssessment | null | undefined} assessment - Assessment object; its `weight` is the Factor, 1 when it has none
 * @returns {number} Assessment Factor
 */
export function getAssessmentWeight(assessment) {
  var factor = assessment ? Number(assessment.weight) : NaN;
  return factor > 0 ? factor : 1;
}

/**
 * @param {CalcEntry | null | undefined} score
 * @param {{ getScoreBucket?: (score: any) => string } | null | undefined} opts
 */
export function _scoreBucket(score, opts) {
  if (opts && typeof opts.getScoreBucket === 'function') return opts.getScoreBucket(score);
  if (score && (score.categoryId || score.category_id)) return 'categorized';
  return score && score.type === 'formative' ? 'uncategorized' : 'categorized';
}

/**
 * @param {CalcEntry | null | undefined} score
 */
export function _isScoredEvidence(score) {
  return !!(score && Number(score.score) > 0);
}

/**
 * @param {{ gradingSystem?: string } | null | undefined} course
 */
export function courseShowsLetterGrades(course) {
  return !!course && (course.gradingSystem === 'letter' || course.gradingSystem === 'both');
}

/* A score entry's value on the 0–4 scale. Points and Complete/Incomplete
   work read as the level the class's Points to Proficiency table gives
   (72% is Developing on the default table), the same level its competency
   and its gradebook cell show; a proficiency level is itself. `outOf` is a
   points score's own total for the student (pointsOwnTotal), when it has one. */
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 * @param {number | string | null | undefined} rawScore
 * @param {number | string | null | undefined} outOf
 */
export function _normalizeAssessmentEntryValue(cid, assessment, rawScore, outOf) {
  if (rawScore == null || rawScore === '') return null;
  var num = Number(rawScore);
  if (!isFinite(num)) return null;
  if (isPointsScored(assessment)) {
    var own = Number(outOf) > 0 ? Number(outOf) : 0;
    var max = isCompletionScored(assessment) ? COMPLETE_MAX_POINTS : own || pieceTotal(assessment);
    if (max > 0) return pointsToProf(Math.max(0, num), max, _scaleOf(cid));
  }
  return num;
}

/* A rubric level's value on one criterion: its custom point value, or the
   level itself. A + or − moves a third of the way to the next level's value,
   as fv_rubric_level_value does on the server. Null for anything but 1–4
   (0 is a cleared score). */
/**
 * @param {CalcRubric} criterion
 * @param {number | string | null | undefined} level
 * @param {number | string | null | undefined} [mod]
 */
export function _rubricLevelValue(criterion, level, mod) {
  var n = Number(level);
  if (!(n === 1 || n === 2 || n === 3 || n === 4)) return null;
  var custom = (criterion && criterion.levelValues) || {};
  /**
   * @param {number} l
   */
  function valueOf(l) {
    var v = custom[l] != null && custom[l] !== '' ? Number(custom[l]) : NaN;
    return isFinite(v) ? v : l;
  }
  var value = valueOf(n);
  var m = normalizeScoreMod(n, mod);
  if (m > 0) return value + (valueOf(n + 1) - value) * SCORE_MOD_STEP;
  if (m < 0) return value - (value - valueOf(n - 1)) * SCORE_MOD_STEP;
  return value;
}

// A criterion's top value: the most any level is worth (4 by default).
/**
 * @param {CalcRubric} criterion
 */
export function _rubricCriterionMax(criterion) {
  var max = 0;
  [1, 2, 3, 4].forEach(function (l) {
    var v = _rubricLevelValue(criterion, l, 0);
    if (/** @type {number} */ (v) > max) max = /** @type {number} */ (v);
  });
  return max;
}

// A criterion still on the standard values, 1 to 4 points for levels 1 to 4.
/**
 * @param {CalcRubric} criterion
 */
export function _isStandardCriterion(criterion) {
  return [1, 2, 3, 4].every(function (l) {
    return _rubricLevelValue(criterion, l, 0) === l;
  });
}

/**
 * @param {CalcRubric} criterion
 */
export function _rubricCriterionWeight(criterion) {
  var weight = criterion.weight == null || criterion.weight === '' ? 1 : Number(criterion.weight);
  return isFinite(weight) && weight >= 0 ? weight : 1;
}

/** A rubric assessment's scored criteria: { value, max, weight } each, where
   value is the average of the criterion's competency scores in its own
   points. Undefined when the assessment isn't rubric-scored, null when no
   criterion is scored. When every criterion weighs 0 they count equally.
   `forPercent`: for the course %, a criterion on the standard 1–4 values
   counts each level as its Counts As percent of 4 points; a criterion with
   its own point values keeps them.
   @returns {Array<{ value: number, max: number, weight: number }> | null | undefined}
 * @param {string} cid
 * @param {CalcAssessment} assessment
 * @param {CalcEntry[]} entries
 * @param {boolean} [forPercent]
 */
export function _rubricScoredCriteria(cid, assessment, entries, forPercent) {
  var rubricId = assessment && (assessment.rubricId || assessment.rubric_id);
  if (!rubricId || isPointsScored(assessment) || typeof getRubricById !== 'function') return undefined;
  var rubric = getRubricById(cid, rubricId);
  var criteria = (rubric && rubric.criteria) || [];
  if (criteria.length === 0) return undefined;

  /** @type {{ value: number; max: number; weight: number; }[]} */
  var scored = [];
  criteria.forEach(function (/** @type {CalcRubric} */ criterion) {
    if (!criterion) return;
    var asPercent = forPercent && _isStandardCriterion(criterion);
    // A criterion with no competencies stores its score under its own id.
    var tagIds = rubricCriterionScoreKeys(criterion);
    var values = (entries || [])
      .filter(function (entry) {
        return entry.assessmentId === assessment.id && tagIds.indexOf(entry.tagId) >= 0;
      })
      .map(function (entry) {
        var value = _rubricLevelValue(criterion, entry.score, entry.mod);
        return value != null && asPercent ? _levelPoints(cid, value) : value;
      })
      .filter(function (value) {
        return value != null;
      });
    if (values.length === 0) return;
    var avg =
      values.reduce(function (sum, value) {
        return sum + value;
      }, 0) / values.length;
    scored.push({ value: avg, max: _rubricCriterionMax(criterion), weight: _rubricCriterionWeight(criterion) });
  });
  if (scored.length === 0) return null;
  var totalWeight = scored.reduce(function (sum, c) {
    return sum + c.weight;
  }, 0);
  if (!(totalWeight > 0))
    scored.forEach(function (c) {
      c.weight = 1;
    });
  return scored;
}

/** A rubric assessment's overall on the 0–4 scale (read-paths §1.1,
   fv_assessment_overall on the server). Scores are stored per competency,
   so each criterion is the average of its competencies' scores and counts
   once, as a share of its top value (6 of 10 points = 2.4). Criteria combine
   by weight; unscored criteria and weight-0 criteria are left out (all
   scored criteria at 0 count equally). `entries` may hold the student's
   other scores too. Statuses are not applied. Returns null when no criterion
   is scored, and undefined when the assessment isn't rubric-scored, so the
   caller averages its entries as before.
   @returns {number | null | undefined}
 * @param {string} cid
 * @param {CalcAssessment} assessment
 * @param {CalcEntry[]} entries
 */
export function getRubricAssessmentScore(cid, assessment, entries) {
  var scored = _rubricScoredCriteria(cid, assessment, entries);
  if (!scored) return scored;
  var totalWeight = 0;
  var weightedSum = 0;
  scored.forEach(function (c) {
    totalWeight += c.weight;
    weightedSum += c.weight * (c.max > 0 ? (c.value / c.max) * 4 : 0);
  });
  return Math.max(0, Math.min(4, weightedSum / totalWeight));
}

/* A rubric assessment's points for one student, for the course %: each
   scored criterion's value out of its top value, times its weight. Excused
   is null; not submitted is 0 out of every criterion's top value.
   Undefined when the assessment isn't rubric-scored. */
/**
 * @param {string} cid
 * @param {string} studentId
 * @param {CalcAssessment} assessment
 */
export function _rubricAssessmentPoints(cid, studentId, assessment) {
  var entries = (_scoreRead.scores(cid)[studentId] || []).filter(function (/** @type {CalcEntry} */ entry) {
    return entry.assessmentId === assessment.id;
  });
  var scored = _rubricScoredCriteria(cid, assessment, entries, true);
  if (scored === undefined) return undefined;
  var status = _scoreRead.status(cid, studentId, assessment.id);
  if (status === 'EXC') return null;
  if (status === 'NS') {
    var full = _rubricFullPoints(cid, assessment).possible;
    return full > 0 ? { earned: 0, possible: full } : null;
  }
  if (!scored) return null;
  var earned = 0;
  var possible = 0;
  scored.forEach(function (c) {
    earned += c.weight * c.value;
    possible += c.weight * c.max;
  });
  return possible > 0 ? { earned: earned, possible: possible } : null;
}

/* A rubric's points when every criterion is at its top value, by weight:
   { possible, criteria } (criteria = how many), as not-submitted work
   counts out of. When every criterion weighs 0 they count equally. */
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 */
export function _rubricFullPoints(cid, assessment) {
  // assessment.rubric: a rubric not saved yet (the assessment form's draft).
  var rubric = assessment.rubric || getRubricById(cid, assessment.rubricId || assessment.rubric_id);
  var criteria = ((rubric && rubric.criteria) || []).filter(Boolean);
  var weights = criteria.map(_rubricCriterionWeight);
  var anyWeight = weights.some(function (/** @type {number} */ w) {
    return w > 0;
  });
  var possible = criteria.reduce(function (
    /** @type {number} */ sum,
    /** @type {CalcRubric} */ c,
    /** @type {number} */ i,
  ) {
    return sum + (anyWeight ? weights[i] : 1) * _rubricCriterionMax(c);
  }, 0);
  return { possible: possible, criteria: criteria.length };
}

/* A competency removed from the class (section.removed_at) keeps its scores
   so it can come back, but they stop counting: only the class's own
   competencies count toward an assessment and the course % (Colin,
   2026-10-22). A class with no competencies yet removes nothing. */
/**
 * @param {string} cid
 * @param {string} tagId
 */
export function _isRemovedCompetency(cid, tagId) {
  return !isUnlinkedTag(tagId) && getAllTags(cid).length > 0 && !getSectionForTag(cid, tagId);
}

/**
 * @param {string} cid
 * @param {string} studentId
 * @param {string} assessmentId
 * @returns {any} The level (0-4), 0 with no scores, or null for work that does not count. Typed loosely because callers outside this file compare it (`v > 0`) before checking for null.
 */
export function getAssessmentOverallScore(cid, studentId, assessmentId) {
  var cacheKey = _ck(cid) + ':' + studentId + ':' + assessmentId;
  if (_assessmentOverallCache[cacheKey] !== undefined) return _assessmentOverallCache[cacheKey];

  var assessment = _getAssessMap(cid).get(assessmentId);
  // A DIBELS benchmark is a reading record, not graded work: it counts
  // toward no grade, whatever its status.
  if (!assessment || isDibelsScored(assessment)) {
    _assessmentOverallCache[cacheKey] = null;
    return null;
  }

  var status = _scoreRead.status(cid, studentId, assessmentId);
  // Status enum matches the server CHECK constraint on set_score_status:
  // 'NS' | 'EXC' | 'LATE'. Long-form desktop-era values are rewritten by
  // _migrateAssignmentStatusFormat() on boot.
  if (status === 'EXC') {
    _assessmentOverallCache[cacheKey] = null;
    return null;
  }
  if (status === 'NS') {
    _assessmentOverallCache[cacheKey] = 0;
    return 0;
  }

  var entries = _orderedEntries(cid, studentId).filter(function (/** @type {CalcEntry} */ entry) {
    return entry.assessmentId === assessmentId;
  });
  var rubricResult = getRubricAssessmentScore(cid, assessment, entries);
  if (rubricResult !== undefined) {
    _assessmentOverallCache[cacheKey] = rubricResult;
    return rubricResult;
  }

  // A points score is one number for the assessment: the one entry that
  // holds it (_pieceScoreEntry), whatever else is stored on the piece.
  var points = isPointsScored(assessment);
  if (points) {
    var one = _pieceScoreEntry(cid, studentId, assessment, _holdsPoints);
    entries = one ? [one] : [];
  }
  // A leftover overall score (from before the assessment was linked to a
  // competency) must not count beside the new scores, nor beside levels
  // left under competencies the piece no longer measures.
  var countsOverallKey =
    points || (isUnlinkedTag(scoreTagIds(assessment, cid)[0]) && _overallStandsAlone(entries, assessmentId));
  var values = entries
    .filter(function (/** @type {CalcEntry} */ entry) {
      // A removed competency's scores don't count.
      if (!points && _isRemovedCompetency(cid, entry.tagId)) return false;
      // Nor does a level under a competency the piece no longer measures.
      if (!points && !_pieceMeasures(cid, assessmentId, entry.tagId)) return false;
      // A proficiency entry with no level (a cleared level, or one that only
      // holds a comment) is unscored, not a 0.
      if (!points && !(Number(entry.score) > 0)) return false;
      return countsOverallKey || !isUnlinkedTag(entry.tagId);
    })
    .map(function (/** @type {CalcEntry} */ entry) {
      // A proficiency level counts with its + or − (3+ = 3.33).
      var raw = isPointsScored(assessment) ? entry.score : entry.score > 0 ? scoreModValue(entry) : entry.score;
      return _normalizeAssessmentEntryValue(cid, assessment, raw, points ? _ownOutOf(entry) : null);
    })
    .filter(function (/** @type {number | null} */ value) {
      return value != null;
    });

  if (values.length === 0) {
    _assessmentOverallCache[cacheKey] = null;
    return null;
  }

  var result =
    values.reduce(function (/** @type {number} */ sum, /** @type {number} */ value) {
      return sum + value;
    }, 0) / values.length;
  _assessmentOverallCache[cacheKey] = result;
  return result;
}

/* The mean of a student's overall levels on a group of assessments, each
   counted its Factor times. { mean, count }, or null when none is scored.
   Missing work follows the class's grading style (Colin, 2026-11-03): in a
   Proficiency or Both class it is no evidence here, as in competency
   proficiency (the BC scale has no level 0); in a Letter class all of it,
   points, proficiency and rubric work, is a 0 level, so the level agrees
   with the % beside it. Competency proficiency leaves it out in every
   class; the % and the column Class Averages keep their rules. */
/**
 * @param {string} cid
 * @param {string} studentId
 * @param {CalcAssessment[]} assessments
 */
export function _factoredMeanLevel(cid, studentId, assessments) {
  var sum = 0;
  var factors = 0;
  var count = 0;
  var noEvidence = courseGradeMode(cid) !== 'letter';
  (assessments || []).forEach(function (assessment) {
    if (noEvidence && _scoreRead.status(cid, studentId, assessment.id) === 'NS') return;
    var value = getAssessmentOverallScore(cid, studentId, assessment.id);
    if (value == null) return;
    var factor = getAssessmentWeight(assessment);
    sum += factor * value;
    factors += factor;
    count++;
  });
  return count ? { mean: sum / factors, count: count } : null;
}

/**
 * @param {string} cid
 * @param {string} studentId
 * @param {string} categoryId
 */
export function getCategoryAverage(cid, studentId, categoryId) {
  var cacheKey = _ck(cid) + ':' + studentId + ':' + categoryId;
  if (_categoryAvgCache[cacheKey] !== undefined) return _categoryAvgCache[cacheKey];

  var levels = _factoredMeanLevel(
    cid,
    studentId,
    _scopedAssessments(cid).filter(function (/** @type {CalcAssessment} */ assessment) {
      return (assessment.categoryId || assessment.category_id || null) === categoryId;
    }),
  );
  var result = levels ? levels.mean : null;
  _categoryAvgCache[cacheKey] = result;
  return result;
}

/* What each step (COUNTS_AS_STEPS, 1 to 4 with + and −) counts as in the
   course %, lowest first, from a Counts As percents object: a whole level's
   own value or the default, and a step left out a third of the way between
   its whole levels. */
/**
 * @param {Record<string, any> | null | undefined} percents
 */
export function countsAsStepPercents(percents) {
  /** @type {Record<number, number>} */
  var d = DEFAULT_GRADING_SCALE.percents;
  /** @type {Record<string, number | string | null>} */
  var p = percents || d;
  /**
   * @param {number | string} key
   */
  function num(key) {
    var v = p[key] === '' || p[key] == null ? NaN : Number(p[key]);
    return isFinite(v) ? Math.max(0, Math.min(100, v)) : null;
  }
  /** @type {Record<string, any>} */
  var whole = {};
  [1, 2, 3, 4].forEach(function (l) {
    var v = num(l);
    whole[l] = v == null ? d[l] : v;
  });
  return COUNTS_AS_STEPS.map(function (step) {
    var own = num(step.key);
    if (own != null) return own;
    var l = parseInt(step.key, 10);
    if (step.key.slice(-1) === '+') return whole[l] + (whole[l + 1] - whole[l]) / 3;
    return whole[l] - (whole[l] - whole[l - 1]) / 3;
  });
}
// The class's steps; with no class, the defaults.
/**
 * @param {string} cid
 */
export function _levelPercents(cid) {
  var scale = cid && typeof getGradingScale === 'function' ? _scaleOf(cid) : null;
  return countsAsStepPercents(scale && scale.percents);
}
// Level ÷ 4 at every step, the default.
/**
 * @param {number[]} steps
 */
export function _isLinearPercents(steps) {
  return COUNTS_AS_STEPS.every(function (step, i) {
    return Math.abs(steps[i] - step.at * 25) < 1e-9;
  });
}

/* A level from 0 to 4 as the percent it counts as. A step (3+ is 3.33)
   counts as its own Counts As value; between steps (an average of 2.9) it
   is that far along the line to the next step. Below 1 it runs down to 0.
   With the default percents this is level ÷ 4, worked out the same way as
   before so no grade moves by a rounding hair. */
/**
 * @param {string | null | undefined} cid
 * @param {number | null | undefined} value
 */
export function levelToPercent(cid, value) {
  if (value == null) return null;
  var v = Math.max(0, Math.min(4, Number(value)));
  if (!(v > 0)) return 0;
  var p = _levelPercents(/** @type {string} */ (cid));
  if (_isLinearPercents(p)) return (v / 4) * 100;
  if (v <= 1) return p[0] * v;
  for (var i = 0; i < COUNTS_AS_STEPS.length - 1; i++) {
    var a = COUNTS_AS_STEPS[i].at;
    var b = COUNTS_AS_STEPS[i + 1].at;
    if (v <= b + 1e-9) return p[i] + ((p[i + 1] - p[i]) * (v - a)) / (b - a);
  }
  return p[p.length - 1];
}

/* A level as points out of 4 for the course %: the level itself with the
   default percents, else its percent of 4. */
/**
 * @param {string} cid
 * @param {number | null | undefined} value
 */
export function _levelPoints(cid, value) {
  var v = Math.max(0, Math.min(4, Number(value) || 0));
  var p = _levelPercents(cid);
  if (_isLinearPercents(p)) return v;
  return (levelToPercent(cid, v) / 100) * 4;
}

/* BC reporting: under 50% is IE (Insufficient Evidence) until the course
   ends, and F only after (Colin, 2026-10-27). Whatever way the % was earned
   (points, proficiency, Complete/Incomplete); proficiency words such as
   Emerging are never replaced. The course has ended once today reaches the
   class's last reporting term's end (the final report's date), or while
   that last term is the one in view, as the final report is. A class with
   no reporting terms never ends, so it shows IE. With no class given, F. */
/**
 * @param {number | null | undefined} R
 * @param {string} [cid]
 */
export function percentageToLetter(R, cid) {
  if (R == null) return null;
  var r = _onPaper(R);
  // Every band but the last (F, which turns on whether the course ended).
  for (var i = 0; i < BC_LETTER_BANDS.length - 1; i++) {
    if (r >= BC_LETTER_BANDS[i].min) return BC_LETTER_BANDS[i].label;
  }
  return cid == null || courseHasEnded(cid) ? 'F' : 'IE';
}

/**
 * Whether a class's course is over, so a failing grade shows F, not IE.
 * @param {string} cid
 */
export function courseHasEnded(cid) {
  var terms = typeof getReportingTerms === 'function' ? getReportingTerms(cid) : [];
  if (!terms.length) return false;
  var last = terms[terms.length - 1];
  var active = _activeTerm[cid];
  if (active && Number(active.ordinal) === Number(last.ordinal)) return true;
  var today = typeof courseToday === 'function' ? courseToday(cid) : '';
  return !!(today && last.ends_on && today >= last.ends_on);
}

/* A points-scored assessment's points for one student, or null when it
   doesn't count: excused, or not graded yet. Not submitted counts as 0.
   Points work can earn extra credit up to twice its maximum. Possible is
   the student's own total when they have one (pointsPossibleFor), so 8 of
   their 9 counts as 8 / 9. */
/**
 * @param {string} cid
 * @param {string} studentId
 * @param {CalcAssessment} assessment
 */
export function _assessmentPoints(cid, studentId, assessment) {
  var status = _scoreRead.status(cid, studentId, assessment.id);
  if (status === 'EXC') return null;
  var possible = pointsPossibleFor(cid, studentId, assessment);
  if (!(possible > 0)) return null;
  if (status === 'NS') return { earned: 0, possible: possible };
  var entry = _pieceScoreEntry(cid, studentId, assessment, _holdsPoints);
  if (!isScoreEntered(assessment, entry)) return null;
  var cap = isCompletionScored(assessment) ? possible : possible * POINTS_EXTRA_CREDIT_FACTOR;
  // isScoreEntered is false when there is no entry.
  return { earned: Math.max(0, Math.min(cap, Number(/** @type {Score} */ (entry).score) || 0)), possible: possible };
}

/* ── Class Averages ───────────────────────────────────────────
   One rule for what each student counts for in a gradebook column, used by
   every Class Average: the Competencies view, the printed grade sheet and
   the CSV export. A status counts as it does in the student's own grade for
   that kind of work (Colin, 2026-10-22):
   - Points and Complete/Incomplete work, as in the course %: Excused is
     left out, Not Submitted counts as 0 (_assessmentPoints,
     getAssessmentOverallScore follow the same rule).
   - Proficiency and rubric work, as in competency proficiency: Excused and
     Not Submitted are both left out. Missing work is no evidence, not a
     level of 0; the BC proficiency scale has none.
   - Except in a Letter class, where the column follows the grading style
     (Colin, 2026-11-03: "Follow the grading style"): Missing proficiency
     and rubric work counts as 0 there, as it does in the % and the level
     averages (letterProficiency).
   Students without a score are left out. */
/** @type {Record<string, Record<string, string>>} */
export var COLUMN_STATUS_RULES = {
  points: { EXC: 'out', NS: 'zero' },
  proficiency: { EXC: 'out', NS: 'out' },
  letterProficiency: { EXC: 'out', NS: 'zero' },
};

/* What one student counts for in one column, or null when they don't.
   `col.assessment` is the assessment. `col.tagIds` narrows it to one
   competency, or a rubric criterion's competencies (each student's value is
   the mean of their scores on them). `col.measure: 'level'` reads points
   work as a proficiency, as the printed sheet can. Returns { value } (a
   level), or { earned, possible } for points work read as points. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {CalcEntry} col
 */
export function columnCountedValue(cid, sid, col) {
  var a = col.assessment;
  if (!a || isDibelsScored(a)) return null;
  var status = _scoreRead.status(cid, sid, a.id);
  if (isPointsScored(a)) {
    var pointsRule = COLUMN_STATUS_RULES.points[status];
    if (pointsRule === 'out') return null;
    if (col.measure === 'level') {
      var level = pointsRule === 'zero' ? 0 : getAssessmentOverallScore(cid, sid, a.id);
      return level == null ? null : { value: level };
    }
    return _assessmentPoints(cid, sid, a);
  }
  var rules =
    courseGradeMode(cid) === 'letter' ? COLUMN_STATUS_RULES.letterProficiency : COLUMN_STATUS_RULES.proficiency;
  var profRule = rules[status];
  if (profRule === 'out') return null;
  if (profRule === 'zero') return { value: 0 };
  if (col.tagIds && col.tagIds.length) {
    var entries = _scoreRead.scores(cid)[sid] || [];
    /** @type {number[]} */
    var vals = [];
    _columnScoreKeys(cid, a, col.tagIds).forEach(function (key) {
      if (!_pieceMeasures(cid, a.id, key)) return;
      if (isUnlinkedTag(key) && !_overallStandsAlone(entries, a.id)) return;
      var entry = entries.find(function (/** @type {CalcEntry} */ e) {
        return e.assessmentId === a.id && e.tagId === key;
      });
      if (entry && entry.score > 0) vals.push(scoreModValue(entry));
    });
    if (!vals.length) return null;
    return {
      value:
        vals.reduce(function (x, y) {
          return x + y;
        }, 0) / vals.length,
    };
  }
  var cell = assessmentCellValue(cid, sid, a);
  return cell.kind === 'level' ? { value: cell.value } : null;
}

/* The Class Average of one column: the mean of what each student counts
   for (columnCountedValue). Points work read as points returns
   { avg (points), pct, count, mixed }, extra credit up to its cap; pct is
   pooled (all earned over all possible, each student's own total counted),
   and mixed says some student's total is not the piece's, so avg over the
   piece's total is not the class's % (classColumnAverageText then gives the
   pooled %); everything else
   returns { avg (a level), count }. Null when nobody counts. */
/**
 * @param {string} cid
 * @param {CalcStudent[]} students
 * @param {CalcEntry} col
 */
export function classColumnAverage(cid, students, col) {
  var asPoints = col.assessment && isPointsScored(col.assessment) && col.measure !== 'level';
  var total = 0;
  var possible = 0;
  var count = 0;
  let mixed = false;
  (students || []).forEach(function (s) {
    var v = /** @type {{ earned: number, possible: number, value: number } | null} */ (
      columnCountedValue(cid, s.id, col)
    );
    if (!v) return;
    if (asPoints) {
      total += v.earned;
      possible += v.possible;
      if (_onPaper(/** @type {any} */ (v).possible) !== _onPaper(pieceTotal(col.assessment) || 100)) mixed = true;
    } else {
      total += v.value;
    }
    count++;
  });
  if (!count) return null;
  if (!asPoints) return { avg: total / count, count: count };
  const res = /** @type {any} */ ({ avg: total / count, pct: (total / possible) * 100, count: count });
  if (mixed) res.mixed = true;
  return res;
}

/* The class average on one points or Complete/Incomplete assessment, as
   the course % counts it (classColumnAverage). */
/**
 * @param {string} cid
 * @param {CalcStudent[]} students
 * @param {CalcAssessment} assessment
 */
export function getClassPointsAverage(cid, students, assessment) {
  return classColumnAverage(cid, students, { assessment: assessment });
}

/* Whether a score is above what its assessment allows: 4 on proficiency work, Complete (1) on Complete/Incomplete
   work, and twice the maximum on points work, which can earn extra credit. `outOf` is the student's own total on
   points work (pointsOwnTotal), when they have one. */
/**
 * @param {CalcAssessment} assessment
 * @param {number} value
 * @param {number | string | null | undefined} outOf
 */
export function isScoreOutOfRange(assessment, value, outOf) {
  if (isCompletionScored(assessment)) return value > COMPLETE_MAX_POINTS;
  if (isPointsScored(assessment))
    return (
      value > ((Number(outOf) > 0 ? Number(outOf) : 0) || pieceTotal(assessment) || 100) * POINTS_EXTRA_CREDIT_FACTOR
    );
  return value > 4;
}

/* A student's percentage on a group of assessments (one category, or the
   whole class when it has none), counted like a traditional gradebook:
   points earned out of points possible. Points-scored work counts its own
   points, so 2.75/6 + 14.25/24 is 17/30 = 56.7%. Rubric work counts its
   criteria's points, like Schoology and Teams (four 4-point criteria = 16).
   A proficiency level counts as that many points out of 4 (3 = 75%,
   3+ = 83.3%). Each assessment's points earned and possible are multiplied
   by its Factor (4/6 at 4x counts as 16/24). Returns { pct, count }
   (count = graded assessments), or null when nothing in the group is graded.
   calcMode 'percent' (a category set to Average of Percentages,
   categoryCalcMode): each assessment becomes its own percent first, and the
   percents are averaged, each counted its Factor times, so a 20-point
   rubric and an 8-point one count the same. */
/**
 * @param {string} cid
 * @param {string} studentId
 * @param {CalcAssessment[]} assessments
 * @param {string} [calcMode]
 */
export function getAssessmentGroupPercentage(cid, studentId, assessments, calcMode) {
  var averaged = calcMode === 'percent';
  var earned = 0;
  var possible = 0;
  var pctSum = 0;
  var factors = 0;
  var count = 0;
  (assessments || []).forEach(function (assessment) {
    var pts = _assessmentEarnedPossible(cid, studentId, assessment);
    if (!pts) return;
    var factor = getAssessmentWeight(assessment);
    if (averaged) {
      if (!(pts.possible > 0)) return;
      pctSum += factor * (pts.earned / pts.possible) * 100;
      factors += factor;
    } else {
      earned += factor * pts.earned;
      possible += factor * pts.possible;
    }
    count++;
  });
  if (averaged) return count > 0 && factors > 0 ? { pct: pctSum / factors, count: count } : null;
  return count > 0 && possible > 0 ? { pct: (earned / possible) * 100, count: count } : null;
}

/* What one assessment is worth in the course %, for the line under its
   scoring ("Counts as 20 points in Current Events"):
     { kind: 'points', points, base, criteria, factor, category }
        Total Points category, or a class with no categories. base is the
        points before the Factor; criteria is a rubric's criterion count.
     { kind: 'percent', factor, category }  Average of Percentages category.
     { kind: 'uncategorized' }  the class has categories and this has none.
     { kind: 'zero', category } its category is worth 0%.
   null when no % is shown (a Proficiency class) or the work counts toward
   no grade (DIBELS). category is the category's name, or null. */
/**
 * @returns {CourseWorth | null}
 * @param {string} cid
 * @param {CalcAssessment} assessment
 */
export function assessmentCourseWorth(cid, assessment) {
  if (!assessment || isDibelsScored(assessment) || courseGradeMode(cid) === 'proficiency') return null;
  var categories = (typeof getCategories === 'function' && getCategories(cid)) || [];
  var categoryId = assessment.categoryId || assessment.category_id || null;
  /** @type {{ id: string, name?: string, weight?: number } | null} */
  var category = null;
  if (categories.length) {
    category =
      categories.find(function (/** @type {CalcEntry} */ c) {
        return c.id === categoryId;
      }) || null;
    if (!category) return { kind: 'uncategorized' };
    if (!(Number(category.weight || 0) > 0)) return { kind: 'zero', category: category.name || '' };
  }
  var factor = getAssessmentWeight(assessment);
  var name = category ? category.name || '' : null;
  if (category && _categoryMode(category) === 'percent') return { kind: 'percent', factor: factor, category: name };
  var base = 4;
  var criteria = null;
  if (isPointsScored(assessment)) {
    base = pieceTotal(assessment);
  } else if (
    (assessment.rubric || assessment.rubricId || assessment.rubric_id) &&
    typeof getRubricById === 'function'
  ) {
    var full = _rubricFullPoints(cid, assessment);
    if (full.criteria) {
      base = full.possible;
      criteria = full.criteria;
    }
  }
  return { kind: 'points', points: base * factor, base: base, criteria: criteria, factor: factor, category: name };
}

/* One assessment's share of its category, as the course % counts it, for
   the share bar under the assessment form's scoring. Read-only: it uses the
   same weights getAssessmentGroupPercentage gives each assessment, assuming
   every one is scored.
     Total Points category (or a class with no categories): its points times
       its Factor over the category's total (assessmentCourseWorth's points).
     Average of Percentages category: its Factor over the sum of Factors.
   assessment is the form's live values; one with an id stands in for the
   saved assessment with that id. Returns
     { kind: 'share', share, category, mode, parts }
        share 0–1; category the category's name, or null in a class with no
        categories; parts [{ id, title, share, self }], this one first, then
        the others in the class's order, leaving out any that count nothing.
   or assessmentCourseWorth's { kind: 'uncategorized' } / { kind: 'zero' },
   or null when no % is shown or the work counts toward no grade. */
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 */
export function assessmentCategoryShare(cid, assessment) {
  var worth = assessmentCourseWorth(cid, assessment);
  if (!worth || (worth.kind !== 'points' && worth.kind !== 'percent')) return worth;
  var averaged = worth.kind === 'percent';
  var hasCategories = ((typeof getCategories === 'function' && getCategories(cid)) || []).length > 0;
  var categoryId = assessment.categoryId || assessment.category_id || null;
  var selfId = assessment.id || null;
  var weightOf = function (/** @type {CalcAssessment} */ a, /** @type {CourseWorth | null} */ w) {
    if (averaged) return getAssessmentWeight(a);
    return w && w.kind === 'points' ? w.points : 0;
  };
  var parts = [{ id: selfId, title: assessment.title || '', weight: weightOf(assessment, worth), self: true }];
  ((typeof getAssessments === 'function' && getAssessments(cid)) || []).forEach(
    function (/** @type {CalcAssessment} */ a) {
      if (!a || (selfId && a.id === selfId) || isDibelsScored(a)) return;
      if (hasCategories && (a.categoryId || a.category_id || null) !== categoryId) return;
      parts.push({
        id: a.id,
        title: a.title || '',
        weight: weightOf(a, averaged ? null : assessmentCourseWorth(cid, a)),
        self: false,
      });
    },
  );
  var total = parts.reduce(function (sum, p) {
    return sum + (p.weight > 0 ? p.weight : 0);
  }, 0);
  var shown = parts
    .filter(function (p) {
      return p.self || p.weight > 0;
    })
    .map(function (p) {
      return { id: p.id, title: p.title, share: total > 0 && p.weight > 0 ? p.weight / total : 0, self: p.self };
    });
  return {
    kind: 'share',
    share: shown[0].share,
    category: worth.category,
    mode: averaged ? 'percent' : 'points',
    parts: shown,
  };
}

/* A share (0–1) as a whole percent: "70%", "< 1%" for a sliver. approx puts
   "≈ " before a share the whole number only rounds to (69.7% is "≈ 70%";
   50% stays "50%"). */
/**
 * @param {number} share
 * @param {boolean} approx
 */
export function formatShare(share, approx) {
  var pct = Number(share) * 100;
  if (!(pct > 0)) return '0%';
  if (pct < 0.5) return '< 1%';
  var whole = Math.round(pct);
  return (approx && Math.abs(pct - whole) > 1e-9 ? '\u2248 ' : '') + whole + '%';
}

// A category's Calculation (shared/data.js categoryCalcMode); points when
// the data layer isn't loaded.
/**
 * @param {CalcEntry} category
 */
export function _categoryMode(category) {
  return typeof categoryCalcMode === 'function' ? categoryCalcMode(category) : 'points';
}

/* One assessment's { earned, possible } for the course %, before its Factor,
   or null when it doesn't count (not graded, excused). Points work counts
   its points, rubric work its criteria's points (6 of 10 = 60%), not a
   level; other proficiency work its level as points out of 4. */
/**
 * @param {string} cid
 * @param {string} studentId
 * @param {CalcAssessment} assessment
 */
export function _assessmentEarnedPossible(cid, studentId, assessment) {
  if (isPointsScored(assessment)) return _assessmentPoints(cid, studentId, assessment) || null;
  var rubricPts = _rubricAssessmentPoints(cid, studentId, assessment);
  if (rubricPts !== undefined) return rubricPts || null;
  var level = getAssessmentOverallScore(cid, studentId, assessment.id);
  if (level == null) return null;
  return { earned: _levelPoints(cid, level), possible: 4 };
}

/* A student's grade on any group of assessments (a category, a module, an
   assignment type, a rubric's assessments), as the class shows grades.
   prof: the mean of the scored assessments' overall levels, each counted
   its Factor times, as a category's
   average is worked out (getCategoryAverage). pct: points earned out of
   points possible (getAssessmentGroupPercentage), or the average of
   percents for a category set to it (calcMode, as categoryCalcMode gives
   it; any other group is points). A Proficiency class shows the level, a
   Letter class the letter and %, a Both class both.
   Returns { text, level, prof, pct, count, letter } or null when nothing is
   scored. letter is the letter and % alone ("B 80%"), null in a Proficiency
   class. */
/**
 * @param {string} cid
 * @param {string} studentId
 * @param {CalcAssessment[]} assessments
 * @param {string} [calcMode]
 */
export function assessmentGroupGrade(cid, studentId, assessments, calcMode) {
  var levels = _factoredMeanLevel(cid, studentId, assessments);
  var group = getAssessmentGroupPercentage(cid, studentId, assessments, calcMode);
  return _groupGrade(
    cid,
    levels ? levels.mean : null,
    group ? group.pct : null,
    Math.max(levels ? levels.count : 0, group ? group.count : 0),
  );
}

/* The class average on a group of assessments: each student's group grade,
   averaged, as assessmentGroupGrade shows it. */
/**
 * @param {string} cid
 * @param {string[]} studentIds
 * @param {CalcAssessment[]} assessments
 * @param {string} calcMode
 */
export function classAssessmentGroupGrade(cid, studentIds, assessments, calcMode) {
  /** @type {number[]} */
  var profs = [];
  /** @type {number[]} */
  var pcts = [];
  (studentIds || []).forEach(function (sid) {
    var g = assessmentGroupGrade(cid, sid, assessments, calcMode);
    if (!g) return;
    if (g.prof != null) profs.push(g.prof);
    if (g.pct != null) pcts.push(g.pct);
  });
  var mean = function (/** @type {number[]} */ list) {
    return list.length
      ? list.reduce(function (/** @type {number} */ s, /** @type {number} */ v) {
          return s + v;
        }, 0) / list.length
      : null;
  };
  return _groupGrade(cid, mean(profs), mean(pcts), Math.max(profs.length, pcts.length));
}

/**
 * @param {string} cid
 * @param {number | null} prof
 * @param {number | null} pct
 * @param {number} count
 */
export function _groupGrade(cid, prof, pct, count) {
  if (prof == null && pct == null) return null;
  var mode = courseGradeMode(cid);
  var shownPct = pct == null ? null : _roundPercent(pct, getRoundWholePercent(cid) ? 0 : 1);
  var profText = prof == null ? null : _figureText(prof);
  var pctText = shownPct == null ? null : percentageToLetter(shownPct, cid) + ' ' + shownPct + '%';
  var text = mode === 'letter' ? pctText : mode === 'both' ? [profText, pctText].filter(Boolean).join(' · ') : profText;
  var level =
    mode === 'letter'
      ? shownPct == null
        ? 0
        : _percentLevel(shownPct)
      : /** @type {number} */ (prof) > 0
        ? roundLevel(prof)
        : 0;
  if (!text) return null;
  return {
    text: text,
    level: level,
    prof: prof,
    pct: pct,
    count: count,
    letter: mode === 'proficiency' ? null : pctText,
  };
}

/* How a student's group grade sits against the class's, in the grade the
   class shows first: "4.2% below class", "0.3 above class". */
/**
 * @param {string} cid
 * @param {{ prof?: number | null, pct?: number | null } | null | undefined} mine
 * @param {{ prof?: number | null, pct?: number | null } | null | undefined} cls
 */
export function groupGradeGap(cid, mine, cls) {
  if (!mine || !cls) return null;
  var asPct = courseGradeMode(cid) === 'letter';
  var a = asPct ? mine.pct : mine.prof;
  var b = asPct ? cls.pct : cls.prof;
  if (a == null || b == null) return null;
  var d = _oneDecimal(a - b);
  if (d === 0) return { text: 'Same as class', dir: 0 };
  var amount = Math.abs(d).toFixed(1) + (asPct ? '%' : '');
  return { text: amount + (d > 0 ? ' above class' : ' below class'), dir: d > 0 ? 1 : -1 };
}

/* How one group grade sits against another (a type against all the
   student's work), in the grade the class shows first: { value, text, dir },
   value in % points in a Letter class, else in levels; text "+8.0%", "−0.3". */
/**
 * @param {string} cid
 * @param {{ prof?: number | null, pct?: number | null } | null | undefined} mine
 * @param {{ prof?: number | null, pct?: number | null } | null | undefined} ref
 */
export function groupGradeDiff(cid, mine, ref) {
  if (!mine || !ref) return null;
  var asPct = courseGradeMode(cid) === 'letter';
  var a = asPct ? mine.pct : mine.prof;
  var b = asPct ? ref.pct : ref.prof;
  if (a == null || b == null) return null;
  var d = _oneDecimal(a - b);
  var sign = d > 0 ? '+' : d < 0 ? '\u2212' : '';
  return { value: d, text: sign + Math.abs(d).toFixed(1) + (asPct ? '%' : ''), dir: d > 0 ? 1 : d < 0 ? -1 : 0 };
}

/* A group grade on the 0–4 scale, for charts: the level, or in a Letter
   class the % as a level (75% is 3), so formatLevel labels the axis. */
/**
 * @param {string} cid
 * @param {{ prof?: number | null, pct?: number | null } | null | undefined} g
 */
export function groupGradeValue(cid, g) {
  if (!g) return null;
  if (courseGradeMode(cid) === 'letter') return g.pct == null ? null : g.pct / 25;
  return g.prof != null ? g.prof : g.pct == null ? null : g.pct / 25;
}

/* A run of dated values on the 0–4 scale, as where it started and where it
   is now: the mean of the first four weeks of values and of the last four.
   A run under eight weeks long splits into its first and second halves.
   points: [{ t (a day number), v }]. Null with fewer than two values or a
   run under two weeks. */
/**
 * @param {{ t: number, v: number }[] | null | undefined} points
 */
export function startAndNow(points) {
  var pts = (points || [])
    .filter(function (p) {
      return p && p.v != null && p.t != null && isFinite(p.v);
    })
    .slice()
    .sort(function (a, b) {
      return a.t - b.t;
    });
  if (pts.length < 2) return null;
  var t0 = pts[0].t;
  var t1 = pts[pts.length - 1].t;
  if (t1 - t0 < 14) return null;
  var win = t1 - t0 >= 56 ? 28 : (t1 - t0) / 2;
  var mean = function (/** @type {{ v: number }[]} */ list) {
    return (
      list.reduce(function (/** @type {number} */ s, /** @type {{ v: number }} */ p) {
        return s + p.v;
      }, 0) / list.length
    );
  };
  var first = pts.filter(function (p) {
    return p.t <= t0 + win;
  });
  var last = pts.filter(function (p) {
    return p.t >= t1 - win;
  });
  return { start: mean(first), now: mean(last), startCount: first.length, nowCount: last.length };
}

/* Where a student's work started and where it is now (the phone card's
   growth line), in the grade the class shows first. A Letter class reads
   each piece's % as the course % counts it (Missing is 0, Excused left
   out); a Proficiency or Both class reads each competency score that counts
   (tagIds; no 0% category work). Start and now are the means of the first
   and last weeks (startAndNow), so one early or late score doesn't decide
   it. Returns { startText, nowText, change, dir, count } (count:
   assessments), with startText null when the work spans under two weeks;
   null when there is no work. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string[]} tagIds
 */
export function studentGrowthLine(cid, sid, tagIds) {
  var letter = courseGradeMode(cid) === 'letter';
  /** @type {({ t: number | null; v: number; })[]} */
  var points = [];
  /** @type {Record<string, boolean>} */
  var ids = {};
  var day = function (/** @type {string | null | undefined} */ d) {
    var t = d ? Math.floor(Date.parse(d) / 86400000) : NaN;
    return isFinite(t) ? t : null;
  };
  if (letter) {
    _scopedAssessments(cid).forEach(function (/** @type {CalcAssessment} */ a) {
      if (isDibelsScored(a) || !countsTowardGrades(cid, a)) return;
      var g = getAssessmentGroupPercentage(cid, sid, [a]);
      if (!g) return;
      ids[a.id] = true;
      points.push({ t: day(a.date), v: g.pct });
    });
  } else {
    (tagIds || []).forEach(function (tid) {
      getCountedTagScores(cid, sid, tid).forEach(function (e) {
        if (!(e.score > 0)) return;
        ids[e.assessmentId] = true;
        points.push({ t: day(e.date), v: Number(e.score) });
      });
    });
  }
  if (!points.length) return null;
  var digits = getRoundWholePercent(cid) ? 0 : 1;
  var text = function (/** @type {number} */ v) {
    if (letter) return _roundPercent(v, digits) + '%';
    var word = levelWord(cid, v);
    return formatLevel(cid, v) + (word ? ' ' + word : '');
  };
  var count = Object.keys(ids).length;
  var run = startAndNow(/** @type {{ t: number, v: number }[]} */ (points));
  if (!run) {
    var mean =
      points.reduce(function (t, p) {
        return t + p.v;
      }, 0) / points.length;
    return { startText: null, nowText: text(mean), change: '', dir: 0, count: count };
  }
  var change;
  var dir;
  if (letter) {
    var d = Math.round((_roundPercent(run.now, digits) - _roundPercent(run.start, digits)) * 10) / 10;
    dir = d > 0 ? 1 : d < 0 ? -1 : 0;
    change = dir ? (dir > 0 ? '+' : '\u2212') + Math.abs(d) + '%' : '';
  } else {
    change = levelChange(run.start, run.now);
    dir = change.charAt(0) === '+' ? 1 : change.charAt(0) === '\u2212' ? -1 : 0;
    if (!dir) change = '';
  }
  return { startText: text(run.start), nowText: text(run.now), change: change, dir: dir, count: count };
}

/* The mean of a student's score entries (getTagScores), each at the value
   the calculations use (3+ is 3.33). Null when there are none. */
/**
 * @param {CalcEntry[] | null | undefined} entries
 */
export function averageLevels(entries) {
  var vals = (entries || [])
    .map(function (e) {
      return Number(e.score);
    })
    .filter(function (v) {
      return v > 0;
    });
  return vals.length
    ? vals.reduce(function (s, v) {
        return s + v;
      }, 0) / vals.length
    : null;
}

/* Each category's share of the course %: its weight times its % over the
   weights of the categories with a %, as getCourseLetterData adds them up.
   { [categoryId]: { points, text } } ("30.0"), {} when no category has a %. */
/**
 * @param {string} cid
 * @param {string} studentId
 */
export function categoryCourseShares(cid, studentId) {
  var assessments = _scopedAssessments(cid);
  /** @type {any[]} */
  var rows = [];
  var weightSum = 0;
  (getCategories(cid) || []).forEach(function (/** @type {CalcEntry} */ category) {
    var pct = getAssessmentGroupPercentage(
      cid,
      studentId,
      assessments.filter(function (/** @type {CalcAssessment} */ a) {
        return (a.categoryId || a.category_id || null) === category.id;
      }),
      _categoryMode(category),
    );
    if (pct == null) return;
    var weight = Number(category.weight || 0);
    weightSum += weight;
    rows.push({ id: category.id, value: weight * pct.pct });
  });
  /** @type {Record<string, { points: number; text: string; }>} */
  var out = {};
  if (!(weightSum > 0)) return out;
  rows.forEach(function (r) {
    var points = _roundPercent(r.value / weightSum, 1);
    out[r.id] = { points: points, text: points.toFixed(1) };
  });
  return out;
}

/* One rubric criterion's level for a student on one assessment, on the
   0–4 scale (its points as a share of its top value), or null when the
   criterion has no score or the work is excused or not submitted. */
/**
 * @param {string} cid
 * @param {string} studentId
 * @param {CalcAssessment} assessment
 * @param {CalcRubric} criterion
 */
export function rubricCriterionLevel(cid, studentId, assessment, criterion) {
  if (!assessment || !criterion) return null;
  var status = _scoreRead.status(cid, studentId, assessment.id);
  if (status === 'EXC' || status === 'NS') return null;
  var keys = rubricCriterionScoreKeys(criterion);
  var values = (_scoreRead.scores(cid)[studentId] || [])
    .filter(function (/** @type {CalcEntry} */ e) {
      return e.assessmentId === assessment.id && keys.indexOf(e.tagId) >= 0;
    })
    .map(function (/** @type {CalcEntry} */ e) {
      return _rubricLevelValue(criterion, e.score, e.mod);
    })
    .filter(function (/** @type {number | null} */ v) {
      return v != null;
    });
  if (!values.length) return null;
  var max = _rubricCriterionMax(criterion);
  if (!(max > 0)) return null;
  var avg =
    values.reduce(function (/** @type {number} */ s, /** @type {number} */ v) {
      return s + v;
    }, 0) / values.length;
  return Math.max(0, Math.min(4, (avg / max) * 4));
}

/* A 0–4 value as the nearest level a teacher can enter: 3.33 is "3+",
   2.67 is "3−". { level, text }; level is the whole level its colour
   comes from. */
/**
 * @param {number | null | undefined} value
 */
export function nearestScoreLevel(value) {
  if (!(/** @type {number} */ (value) > 0)) return { level: 0, text: '' };
  var near = _nearestStep(/** @type {number} */ (value));
  return { level: near.level, text: formatScoreLevel(near.level, near.mod) };
}

/* The nearest step to the printed figure, as { level, mod }; a tie (2.5)
   goes up. */
/**
 * @param {number} value
 */
export function _nearestStep(value) {
  var steps = Math.round(_onPaper(printedLevel(value) / SCORE_MOD_STEP));
  var level = Math.max(1, Math.min(4, Math.round(steps * SCORE_MOD_STEP)));
  var mod = Math.round((steps * SCORE_MOD_STEP - level) / SCORE_MOD_STEP);
  return { level: level, mod: mod };
}

/* The same step as the grader names it, "Proficient +" (constants.js
   scoreLevelText); '' with none. */
/**
 * @param {number | null | undefined} value
 */
export function nearestScoreLevelName(value) {
  if (!(/** @type {number} */ (value) > 0)) return '';
  var near = _nearestStep(/** @type {number} */ (value));
  return scoreLevelText(near.level, near.mod);
}

/* Whether a class shows its course % as a whole number (86%) rather than
   to one decimal (85.9%). A class setting, like Schoology's; unset, it is on
   for grades 10–12, whose BC report cards show a whole %. */
/**
 * @param {string} cid
 */
export function getRoundWholePercent(cid) {
  var cc = getCourseConfig(cid) || {};
  if (typeof cc.roundPercent === 'boolean') return cc.roundPercent;
  var course = (typeof COURSES !== 'undefined' && COURSES && COURSES[cid]) || {};
  var m = String(course.gradeLevel || '').match(/\d+/);
  var grade = m ? parseInt(m[0], 10) : NaN;
  return grade >= 10 && grade <= 12;
}

/* R to `digits` decimal places. toPrecision drops float noise (85.94999…)
   before rounding. */
/**
 * @param {number} R
 * @param {number} digits
 */
export function _roundPercent(R, digits) {
  var f = Math.pow(10, digits);
  return Math.round(_onPaper(R * f)) / f;
}

/* A worked-out level or percent as it is on paper, to 12 significant
   figures. A + or − is a third, which a computer can't hold exactly, so an
   average that is exactly 2.5 on paper (Emerging, Extending −, Extending −,
   Developing −) can come out 2.4999999999999996. Everything that compares a
   level or percent with a boundary, or rounds one to print it, reads it
   through this first. Only a value within about 5 × 10⁻¹² of a boundary
   reads as on it. The value itself is never changed, only what it is
   compared as. */
/**
 * @param {number | string | null | undefined} v
 */
export function _onPaper(v) {
  var n = Number(v);
  return isFinite(n) ? Number(n.toPrecision(12)) : n;
}

/* A level as it is printed: on paper, to one decimal, a half rounding up
   (2.47 is 2.5, 2.44 is 2.4, an exact 1.65 is 1.7). Everything a teacher,
   student or family reads from a level comes from this one value: the
   figure, the word, the code, the colour, the + or −, the counts by level
   (DECISIONS, "A level reads as it is printed", 2026-11-11). The level
   itself (stored, averaged, sent to the server) is never changed. */
/**
 * @param {number | string | null | undefined} value
 */
export function printedLevel(value) {
  return _oneDecimal(/** @type {number} */ (value));
}

/* The whole level a level reads as (its word, code and colour): the
   printed figure rounded, a half going up. 2.47 prints 2.5 and is 3; 2.44
   prints 2.4 and is 2. 0 stays 0. */
/**
 * @param {number | string | null | undefined} value
 */
export function roundLevel(value) {
  return Math.round(_onPaper(printedLevel(value)));
}

/* A percent as a whole number, as it is printed ("63%"). 62.5 is 63. */
/**
 * @param {number} p
 */
export function _wholePercent(p) {
  return _roundPercent(p, 0);
}

/* The same, for pages outside calc.js that print a % they have worked out
   (a class average, a piece's points %): a % on paper rounded as shown, so
   an exact 57.5% prints 58% there as it does here. */
/**
 * @param {number} p
 */
export function wholePercent(p) {
  return _wholePercent(p);
}

/* A level, % or points to one decimal, on paper, a half rounding up: an
   exact 1.65 is 1.7 however the computer came to it (as 1.65 or as
   1.6499999999999999). Every one-decimal figure calc.js prints, and every
   change between two, comes from this, so equal values print the same. */
/**
 * @param {number} v
 */
export function _oneDecimal(v) {
  return _roundPercent(v, 1);
}

/* The same, for pages outside calc.js that print a % or a points average
   they have worked out to one decimal, so it prints as calc.js prints it. */
/**
 * @param {number} v
 */
export function oneDecimal(v) {
  return _oneDecimal(v);
}

/* The same as text: "1.7", "2.0". */
/**
 * @param {number} v
 */
export function _figureText(v) {
  return _oneDecimal(v).toFixed(1);
}

/**
 * @param {string} cid
 * @param {string} studentId
 * @returns {any} `{ Q, R, S }`: the mean level, the % shown and its letter, the first two null with no evidence. Typed loosely: a caller outside this file reads `.R` inside a callback, where a narrowing it made is lost.
 */
export function getCourseLetterData(cid, studentId) {
  var cacheKey = _ck(cid) + ':' + studentId;
  if (_courseLetterCache[cacheKey]) return _courseLetterCache[cacheKey];

  var categories = getCategories(cid) || [];
  var assessments = _scopedAssessments(cid);
  /** @type {number | null} */
  var Q = null;
  /** @type {number | null} */
  var R = null;

  if (categories.length > 0) {
    var weightedSum = 0;
    var weightTotal = 0;
    var pctSum = 0;
    var pctWeight = 0;
    categories.forEach(function (/** @type {CalcEntry} */ category) {
      var weight = Number(category.weight || 0);
      var avg = getCategoryAverage(cid, studentId, category.id);
      if (avg != null) {
        weightedSum += weight * avg;
        weightTotal += weight;
      }
      var pct = getAssessmentGroupPercentage(
        cid,
        studentId,
        assessments.filter(function (/** @type {CalcAssessment} */ assessment) {
          return (assessment.categoryId || assessment.category_id || null) === category.id;
        }),
        _categoryMode(category),
      );
      if (pct == null) return;
      pctSum += weight * pct.pct;
      pctWeight += weight;
    });
    if (weightTotal > 0) Q = weightedSum / weightTotal;
    if (pctWeight > 0) R = pctSum / pctWeight;
  } else {
    var levels = _factoredMeanLevel(cid, studentId, assessments);
    if (levels) Q = levels.mean;
    var all = getAssessmentGroupPercentage(cid, studentId, assessments);
    if (all) R = all.pct;
  }

  // The letter comes from the % as shown, so 85.95 shows as 86% and an A,
  // and in a class that rounds to a whole %, 85.5 does too.
  var shown = R == null ? null : _roundPercent(R, getRoundWholePercent(cid) ? 0 : 1);
  var result = {
    Q: Q,
    R: shown,
    S: percentageToLetter(shown, cid),
  };
  _courseLetterCache[cacheKey] = result;
  return result;
}

/* ── Proficiency Calculation ────────────────────────────────── */
/** Core algorithm: calculate a proficiency level from a group of scores using the specified method.
 * Filters out zero-scores, sorts by date, then applies the chosen calculation strategy.
 * For 'mode', ties are broken by the most recent score among tied values.
 * For 'decayingAvg', scores are weighted so later entries have more influence.
 * @param {Score[]} scores - Array of score entries to evaluate
 * @param {string} method - Calculation method: 'mostRecent'|'highest'|'mode'|'decayingAvg'
 * @param {number} decayWeight - Weight for decaying average (0-1), default 0.65
 * @param {Record<string, number> | null} [assessmentWeights] - Map of assessmentId to weight multiplier
 * @returns {number} Calculated proficiency level (0-4), or 0 if no valid scores
 */
export function _calcGroup(scores, method, decayWeight, assessmentWeights) {
  const valid = scores.filter(s => s.score > 0);
  if (valid.length === 0) return 0;
  valid.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  switch (method) {
    case 'mostRecent':
      return valid[valid.length - 1].score;
    case 'highest':
      return Math.max(...valid.map(s => s.score)); // safe: valid.length > 0 guaranteed by guard on line 79
    case 'average': {
      // Weighted mean — every valid score contributes equally by default; per-assessment weights scale contributions.
      let sum = 0,
        weightSum = 0;
      valid.forEach(s => {
        const w = (assessmentWeights && assessmentWeights[s.assessmentId]) || 1;
        sum += s.score * w;
        weightSum += w;
      });
      // Not rounded: 3+ and 3 average to 3.17, not 3.
      return weightSum > 0 ? sum / weightSum : 0;
    }
    case 'median': {
      // Sorted-middle — robust against one unusually low/high score.
      // Tie-break on even-length lists: take the higher of the two middles
      // (matches the "cleanest-recent" spirit of FullVision's mode + decay semantics).
      const sorted = valid.map(s => s.score).sort((a, b) => a - b);
      const n = sorted.length;
      if (n % 2 === 1) return sorted[(n - 1) / 2];
      return (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
    }
    case 'mode': {
      // Counted by whole level, so a 3+ and a 3 are both a 3. The result is
      // the most recent score at the most common level, keeping its + or −.
      const levelOf = (/** @type {CalcEntry} */ s) => (s.level != null ? Number(s.level) : Math.round(s.score));
      /** @type {Record<string, any>} */
      const freq = {};
      valid.forEach(s => {
        const w = (assessmentWeights && assessmentWeights[s.assessmentId]) || 1;
        freq[levelOf(s)] = (freq[levelOf(s)] || 0) + w;
      });
      const maxFreq = Math.max(...Object.values(freq)); // safe: freq is non-empty since valid.length > 0
      const modes = Object.keys(freq)
        .filter(k => freq[k] === maxFreq)
        .map(Number);
      for (let i = valid.length - 1; i >= 0; i--) {
        if (modes.includes(levelOf(valid[i]))) return valid[i].score;
      }
      return modes[0];
    }
    case 'decayingAvg': {
      const dw = Math.max(0.01, Math.min(1, decayWeight || 0.65));
      let avg = valid[0].score;
      for (let i = 1; i < valid.length; i++) {
        const w = (assessmentWeights && assessmentWeights[valid[i].assessmentId]) || 1;
        const denom = 1 - dw + dw * w;
        avg = (avg * (1 - dw) + valid[i].score * dw * w) / denom;
      }
      return avg;
    }
    default:
      return valid[valid.length - 1].score;
  }
}

/* "Count Only the Most Recent N" (course.recent_score_limit): a class can
   count only a competency's last N scored entries. Null counts them all. */
/**
 * @param {string} cid
 */
export function getRecentScoreLimit(cid) {
  var cc = (typeof getCourseConfig === 'function' && getCourseConfig(cid)) || {};
  var n = Number(cc.recentScoreLimit);
  return n >= 1 ? Math.floor(n) : null;
}

/* A competency's last n scored entries by date, oldest first. Unscored
   entries never count, so they are dropped first. */
/**
 * @param {CalcEntry[]} scores
 * @param {number} n
 */
export function _lastScoredEntries(scores, n) {
  var valid = scores
    .filter(function (s) {
      return s.score > 0;
    })
    .sort(function (a, b) {
      return (a.date || '').localeCompare(b.date || '');
    });
  return valid.length > n ? valid.slice(valid.length - n) : valid;
}

/** Calculate proficiency from an array of scores, splitting by category and applying weights.
 * @param {Score[]} scores - Array of score entries (mixed summative/formative)
 * @param {string} method - Calculation method: 'mostRecent'|'highest'|'mode'|'decayingAvg'
 * @param {number} decayWeight - Weight for decaying average (0-1), default 0.65
 * @param {Object} [opts] - Additional options
 * @param {{ summative?: number, formative?: number }} [opts.categoryWeights] - { summative: number, formative: number }
 * @param {Record<string, number>} [opts.assessmentWeights] - Map of assessmentId to weight multiplier
 * @param {number | null} [opts.recentLimit] - Count only the last N scored entries (any method but Most Recent); null counts all
 * @param {(entry: Score) => string} [opts.getScoreBucket] - The category bucket an entry counts in
 * @returns {number} Proficiency level (0-4)
 */
export function calcProficiency(scores, method, decayWeight, opts) {
  // Trimmed before the category split, so "the last 3" means the
  // competency's last 3, whatever their categories.
  // @ts-expect-error -- recentLimit null or undefined compares false, so every entry counts, as meant.
  if (opts && opts.recentLimit >= 1 && method !== 'mostRecent') scores = _lastScoredEntries(scores, opts.recentLimit);
  const aw = opts && opts.assessmentWeights;
  const cw = opts && opts.categoryWeights;
  const categorized = scores.filter(s => _scoreBucket(s, opts) === 'categorized');
  const uncategorized = scores.filter(s => _scoreBucket(s, opts) !== 'categorized');

  const summProf = _calcGroup(categorized, method, decayWeight, aw);
  const uncategorizedProf = _calcGroup(uncategorized, method, decayWeight, aw);

  // If no category weights or formative weight is 0, behave as before
  if (!cw || !cw.formative || cw.formative <= 0) return summProf || uncategorizedProf;

  const formProf = uncategorizedProf;
  if (formProf === 0) return summProf; // no formative evidence, use summative only
  if (summProf === 0) return formProf; // no summative evidence, use formative only

  const summW = Number(cw.summative) || 0;
  const formW = Number(cw.formative) || 0;
  const weightTotal = summW + formW;
  if (weightTotal <= 0) return summProf || formProf || 0;
  const raw = (summProf * summW + formProf * formW) / weightTotal;
  return Math.min(4, raw);
}

/* The course's rubric criteria by id: { tagIds, name, rubricId }, for
   rolling a criterion's score up to its competencies. */
/**
 * @param {string} cid
 */
export function _criterionIndex(cid) {
  var key = _ck(cid);
  if (_criterionIndexCache[key]) return _criterionIndexCache[key];
  /** @type {Record<string, any>} */
  var index = {};
  var rubrics = typeof getRubrics === 'function' ? getRubrics(cid) || [] : [];
  rubrics.forEach(function (/** @type {CalcRubric} */ rubric) {
    ((rubric && rubric.criteria) || []).forEach(function (/** @type {CalcRubric} */ c) {
      if (c && c.id)
        index[c.id] = { tagIds: (c.tagIds || []).slice(), name: c.name || 'Criterion', rubricId: rubric.id };
    });
  });
  _criterionIndexCache[key] = index;
  return index;
}

/* The course's rubrics' whole-rubric competencies by rubric id. */
/**
 * @param {string} cid
 */
export function _rubricWholeIndex(cid) {
  var key = _ck(cid) + ':whole';
  if (_criterionIndexCache[key]) return _criterionIndexCache[key];
  /** @type {Record<string, any>} */
  var index = {};
  var rubrics = typeof getRubrics === 'function' ? getRubrics(cid) || [] : [];
  rubrics.forEach(function (/** @type {CalcRubric} */ rubric) {
    if (rubric && rubric.id && (rubric.tagIds || []).length) index[rubric.id] = rubric.tagIds.slice();
  });
  _criterionIndexCache[key] = index;
  return index;
}

// The rubric an assessment is scored with, or null.
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 */
export function _assessmentRubric(cid, assessment) {
  var rubricId = assessment && (assessment.rubricId || assessment.rubric_id);
  if (!rubricId || isPointsScored(assessment) || typeof getRubricById !== 'function') return null;
  return getRubricById(cid, rubricId) || null;
}

/* The competencies an assessment's rubric scores as a whole (rubric.tagIds):
   each gets one combined level per student (wholeRubricLevel), not one per
   criterion. A competency is on the whole rubric or on criteria, never both;
   where both, the whole rubric wins. [] for work with no rubric. */
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 */
export function rubricWholeTagIds(cid, assessment) {
  var rubric = _assessmentRubric(cid, assessment);
  return ((rubric && rubric.tagIds) || []).slice();
}

/* The competencies a rubric scores, each once: its criteria's in criterion
   order, then the whole rubric's (rubric.tagIds). Every view that lists a
   rubric's competencies reads them here. */
/**
 * @param {CalcRubric} rubric
 */
export function rubricScoredTagIds(rubric) {
  /** @type {any[]} */
  var out = [];
  ((rubric && rubric.criteria) || []).forEach(function (/** @type {CalcRubric} */ c) {
    ((c && c.tagIds) || []).forEach(function (/** @type {string} */ t) {
      if (out.indexOf(t) < 0) out.push(t);
    });
  });
  ((rubric && rubric.tagIds) || []).forEach(function (/** @type {string} */ t) {
    if (out.indexOf(t) < 0) out.push(t);
  });
  return out;
}

/* A student's combined level on a rubric assessment, for a whole-rubric
   competency: the rubric's weighted 0-4 average (getRubricAssessmentScore)
   as a percent of 4, read through the class's Points to Proficiency table,
   as a points score is. { score, mod: 0, mixed: false, whole: true,
   average }, or null when no criterion is scored. `entries` may hold the
   student's other scores too. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {CalcAssessment} assessment
 * @param {CalcEntry[]} [entries]
 */
export function wholeRubricLevel(cid, sid, assessment, entries) {
  var average = getRubricAssessmentScore(cid, assessment, entries || _scoreRead.scores(cid)[sid] || []);
  if (average == null) return null;
  return {
    score: pointsToProf(average, 4, _scaleOf(cid)),
    mod: 0,
    mixed: false,
    whole: true,
    average: average,
  };
}

/* The criteria of an assessment's rubric that feed a competency (every
   criterion, for a whole-rubric competency); [] for work with no rubric. A
   view can look them up once per column and pass them to
   competencyLevelFromCriteria. */
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 * @param {string} tagId
 */
export function rubricCriteriaForTag(cid, assessment, tagId) {
  var rubric = _assessmentRubric(cid, assessment);
  var whole = ((rubric && rubric.tagIds) || []).indexOf(tagId) >= 0;
  return ((rubric && rubric.criteria) || []).filter(function (/** @type {CalcRubric} */ c) {
    return c && c.id && (whole || (c.tagIds || []).indexOf(tagId) >= 0);
  });
}

/* The competencies a rubric assessment scores, through its criteria in
   criterion order, then the whole rubric's, without repeats; [] for work
   with no rubric. */
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 */
export function rubricCompetencyIds(cid, assessment) {
  return rubricScoredTagIds(_assessmentRubric(cid, assessment));
}

/* A student's level on one competency of a rubric assessment, from the
   criteria that feed it: one scored criterion gives its level and ±;
   several that agree give that; several that disagree give the lowest,
   ± counted (3− is below 3), with its ±, marked mixed. Null when none is scored or
   the work has no rubric. Competency proficiency itself counts each
   criterion as its own evidence (getTagScores). A whole-rubric competency
   gets its one combined level (wholeRubricLevel). */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {CalcAssessment} assessment
 * @param {string} tagId
 * @param {CalcRubric[]} [criteria]
 */
export function competencyLevelFromCriteria(cid, sid, assessment, tagId, criteria) {
  if (rubricWholeTagIds(cid, assessment).indexOf(tagId) >= 0) return wholeRubricLevel(cid, sid, assessment);
  if (!criteria) criteria = /** @type {CalcRubric[]} */ (rubricCriteriaForTag(cid, assessment, tagId));
  if (!criteria.length) return null;
  var entries = _scoreRead.scores(cid)[sid] || [];
  /** @type {number[]} */
  var levels = [];
  /** @type {number[]} */
  var mods = [];
  criteria.forEach(function (c) {
    var e = entries.find(function (/** @type {CalcEntry} */ x) {
      return x.assessmentId === assessment.id && x.tagId === c.id;
    });
    var v = e ? Number(e.score) || 0 : 0;
    if (!v) return;
    levels.push(v);
    mods.push(normalizeScoreMod(v, e.mod));
  });
  if (!levels.length) return null;
  var same = levels.every(function (l, i) {
    return l === levels[0] && mods[i] === mods[0];
  });
  if (same) return { score: levels[0], mod: mods[0], mixed: false };
  var low = 0;
  levels.forEach(function (l, i) {
    if (l + mods[i] * SCORE_MOD_STEP < levels[low] + mods[low] * SCORE_MOD_STEP) low = i;
  });
  return { score: levels[low], mod: mods[low], mixed: true };
}

/* The rows of a rubric assessment's Competencies view, on desktop and
   phone alike: each competency its criteria feed, then any criterion that
   feeds none, by its own id. A whole-rubric competency has no row: its
   level is worked out from all the criteria. Work with no rubric
   competencies gets its usual score keys (scoreTagIds). */
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 */
export function rubricCompetencyRowKeys(cid, assessment) {
  var comps = rubricCompetencyIds(cid, assessment);
  if (!comps.length) return scoreTagIds(assessment, cid);
  var rubric = _assessmentRubric(cid, assessment);
  var whole = rubricWholeTagIds(cid, assessment);
  return comps
    .filter(function (t) {
      return whole.indexOf(t) < 0;
    })
    .concat(
      ((rubric && rubric.criteria) || [])
        .filter(function (/** @type {CalcRubric} */ c) {
          return c && c.id && !(c.tagIds || []).length;
        })
        .map(function (/** @type {CalcRubric} */ c) {
          return c.id;
        }),
    );
}

/* Where a level set on one row of that view is saved: a competency's level
   goes to every criterion that feeds it; a whole-rubric competency takes
   none (its criteria are scored one by one); any other key is itself. */
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 * @param {string} key
 */
export function rubricRowScoreKeys(cid, assessment, key) {
  if (rubricWholeTagIds(cid, assessment).indexOf(key) >= 0) return [];
  var crits = rubricCriteriaForTag(cid, assessment, key);
  return crits.length
    ? crits.map(function (/** @type {CalcRubric} */ c) {
        return c.id;
      })
    : [key];
}

/* The score keys a column's ids name on an assessment: a criterion id is
   itself; on rubric work a competency id is every criterion that feeds it. */
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 * @param {string[]} ids
 */
export function _columnScoreKeys(cid, assessment, ids) {
  /** @type {any[]} */
  var keys = [];
  ids.forEach(function (id) {
    var crits = rubricCriteriaForTag(cid, assessment, id);
    (crits.length
      ? crits.map(function (/** @type {CalcRubric} */ c) {
          return c.id;
        })
      : [id]
    ).forEach(function (/** @type {string} */ k) {
      if (keys.indexOf(k) < 0) keys.push(k);
    });
  });
  return keys;
}

/**
 * @param {string} cid
 * @param {string} studentId
 * @param {string} tagId
 */
export function getTagScores(cid, studentId, tagId) {
  var cacheKey = _ck(cid) + ':' + studentId + ':' + tagId;
  if (_tagScoresCache[cacheKey]) return _tagScoresCache[cacheKey];

  // In counting order, so the evidence below comes out in it too.
  const studentScores = _orderedEntries(cid, studentId);
  const statuses = _scoreRead.statuses(cid);
  // Use Map for O(1) lookup instead of O(n) find() per score entry
  const assessMap = _getAssessMap(cid);
  const criteria = _criterionIndex(cid);
  const wholeByRubric = _rubricWholeIndex(cid);
  /** @type {Record<string, boolean>} */
  const wholeSeen = {};
  // As of a report, a score only counts when its assessment is in the year
  // to date (dated on or before the report's end, or undated). Both keep a
  // score whose assessment is gone.
  const termActive = !!_activeTerm[cid];
  const everyIds = termActive ? _everyAssessmentIds(cid) : null;
  /** @type {any[]} */
  const filtered = [];
  studentScores.forEach((/** @type {CalcEntry} */ s) => {
    let entry = s;
    if (s.tagId !== tagId) {
      const crit = criteria[s.tagId];
      if (!crit) return;
      const a = assessMap.get(s.assessmentId);
      if (a && (a.rubricId || a.rubric_id) !== crit.rubricId) return;
      if ((wholeByRubric[crit.rubricId] || []).indexOf(tagId) >= 0) {
        // A whole-rubric competency: the rubric's criteria give one
        // combined entry per assessment (wholeRubricLevel), made at the
        // first of them.
        if (!a || wholeSeen[s.assessmentId]) return;
        wholeSeen[s.assessmentId] = true;
        const whole = wholeRubricLevel(cid, studentId, a, studentScores);
        if (!whole) return;
        entry = { ...s, tagId: tagId, score: whole.score, wholeRubric: true, rubricAverage: whole.average };
        delete entry.mod;
      } else {
        // A rubric criterion's score, under the criterion's id, is evidence
        // for each competency the criterion feeds.
        if (crit.tagIds.indexOf(tagId) < 0) return;
        entry = { ...s, tagId: tagId, criterionId: s.tagId, criterionName: crit.name };
      }
    }
    // Only what the piece measures now is evidence (_pieceMeasures).
    if (!_pieceMeasures(cid, s.assessmentId, s.tagId)) return;
    // As of a report, a score drops out only when its assessment is dated
    // after the report's end. A score whose assessment is gone stays, as it
    // does in the year so far, so the gradebook and the report agree.
    // everyIds is set whenever termActive is true.
    if (
      termActive &&
      !assessMap.has(entry.assessmentId) &&
      /** @type {Set<string>} */ (everyIds).has(entry.assessmentId)
    )
      return;
    /* Excused work is left out. So is Missing work (Colin, 2026-11-09:
       "Missing wins everywhere"): a piece marked Missing counts no level,
       even if one is still stored for it. What Missing does to the course %
       and to the average of levels is decided where those are worked out,
       and is not changed. */
    const status = statuses[studentId + ':' + entry.assessmentId];
    if (status === 'EXC' || status === 'NS') return;
    filtered.push(entry);
  });
  // Convert points-mode scores to proficiency, out of the student's own total when they have one
  const scale = _scaleOf(cid);
  var result = filtered.map(s => {
    const assess = assessMap.get(s.assessmentId);
    if (isPointsScored(assess) && assess.maxPoints > 0) {
      // A points 0 is a score (0% is the lowest level, like Incomplete); an
      // entry with no score, which only carries a comment, is no score.
      if (!isScoreEntered(assess, s)) return null;
      return { ...s, rawPoints: s.score, score: pointsToProf(s.score, _ownOutOf(s) || pieceTotal(assess), scale) };
    }
    // A + or − counts in every calculation (3+ = 3.33). `level` keeps the
    // whole-number level for display.
    if (s.score > 0 && normalizeScoreMod(s.score, s.mod)) {
      return { ...s, level: s.score, score: scoreModValue(s) };
    }
    return s;
  });
  result = result.filter(Boolean);
  _tagScoresCache[cacheKey] = result;
  return result;
}

/* A competency's mark on each piece of work, one entry per assessment, as
   the gradebook's competency cell shows it: rubric criteria that feed the
   competency give their one level, or the lowest when they disagree
   (competencyLevelFromCriteria), its ± counted in score. Other entries pass
   through as getTagScores gives them. */
/**
 * @param {string} cid
 * @param {string} studentId
 * @param {string} tagId
 */
export function tagMarksByAssessment(cid, studentId, tagId) {
  /** @type {any[]} */
  var out = [];
  /** @type {Record<string, boolean>} */
  var seen = {};
  var assessMap = _getAssessMap(cid);
  getTagScores(cid, studentId, tagId).forEach(function (/** @type {CalcEntry} */ s) {
    if (!s.criterionId) {
      out.push(s);
      return;
    }
    if (seen[s.assessmentId]) return;
    seen[s.assessmentId] = true;
    var a = assessMap.get(s.assessmentId);
    var lv = a ? competencyLevelFromCriteria(cid, studentId, a, tagId) : null;
    if (!lv) return;
    var mark = Object.assign({}, s, { score: scoreModValue(lv), mixed: lv.mixed });
    delete mark.criterionId;
    delete mark.criterionName;
    delete mark.level;
    delete mark.mod;
    if (lv.mod) Object.assign(mark, { level: lv.score, mod: lv.mod });
    out.push(mark);
  });
  return out;
}

/* Whether an assessment counts toward a student's grades. Work in a 0%
   category counts toward nothing: not the course % and not competency
   proficiency. It still shows as evidence. */
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 */
export function countsTowardGrades(cid, assessment) {
  var categoryId = assessment && (assessment.categoryId || assessment.category_id);
  if (!categoryId) return true;
  var category = getCategoryById(cid, categoryId);
  return !category || Number(category.weight || 0) > 0;
}

/** getTagScores without the scores that count toward nothing (0% category work).
 * The proficiency calculations use these; evidence lists use getTagScores.
 * @param {string} cid - Course ID
 * @param {string} studentId - Student ID
 * @param {string} tagId - Learning tag ID
 * @returns {Score[]} Score entries that count toward the competency level
 */
export function getCountedTagScores(cid, studentId, tagId) {
  // Kept with the evidence list and the category list it was made from, so
  // it is made again when either is (the same test as countsTowardGrades,
  // with the categories read once instead of once per score).
  var cacheKey = _ck(cid) + ':' + studentId + ':' + tagId;
  var scores = getTagScores(cid, studentId, tagId);
  var categories = getCategories(cid) || [];
  var hit = _countedScoresCache[cacheKey];
  if (hit && hit.scores === scores && hit.categories === categories) return hit.counted;
  /** @type {Record<string, any>} */
  var byId = {};
  categories.forEach(function (/** @type {CalcEntry} */ c) {
    if (c && !Object.prototype.hasOwnProperty.call(byId, c.id)) byId[c.id] = c;
  });
  var assessMap = _getAssessMap(cid);
  var counted = scores.filter(function (/** @type {CalcEntry} */ s) {
    var assessment = assessMap.get(s.assessmentId);
    var categoryId = assessment && (assessment.categoryId || assessment.category_id);
    if (!categoryId) return true;
    var category = byId[categoryId];
    return !category || Number(category.weight || 0) > 0;
  });
  _countedScoresCache[cacheKey] = { scores: scores, categories: categories, counted: counted };
  return counted;
}

/* Which side of the legacy summative / formative split a score falls on:
   work in a category is 'categorized', work with none 'uncategorized'
   (counted only when a competency has no categorized evidence). Read from
   the assessment's category alone: the server loads uncategorized work as
   formative, while work just made on this device was created summative, so
   reading its type made a level change on reload. */
/**
 * @param {string} cid
 */
export function _assessmentScoreBucket(cid) {
  var assessMap = _getAssessMap(cid);
  return function (/** @type {CalcEntry} */ score) {
    var assessment = assessMap.get(score.assessmentId);
    if (!assessment) return score && score.type === 'formative' ? 'uncategorized' : 'categorized';
    return assessment.categoryId || assessment.category_id ? 'categorized' : 'uncategorized';
  };
}

/** Calculate proficiency for a single tag using the course's configured method and weights.
 * @param {string} cid - Course ID
 * @param {string} studentId - Student ID
 * @param {string} tagId - Learning tag ID
 * @returns {number} Proficiency level (0-4)
 */
export function getTagProficiency(cid, studentId, tagId) {
  var cacheKey = _ck(cid) + ':' + studentId + ':' + tagId;
  if (_tagProfCache[cacheKey] !== undefined) return _tagProfCache[cacheKey];

  const cc = getCourseConfig(cid);
  const course = COURSES[cid];
  const method = cc.calcMethod || course.calcMethod || 'average';
  const dw = cc.decayWeight != null ? cc.decayWeight : course.decayWeight || 0.65;
  const scores = getCountedTagScores(cid, studentId, tagId);
  const cw = getCategoryWeights(cid);
  const aw = _getAW(cid);
  var result = calcProficiency(scores, method, dw, {
    categoryWeights: cw,
    assessmentWeights: aw,
    recentLimit: getRecentScoreLimit(cid),
    getScoreBucket: _assessmentScoreBucket(cid),
  });
  _tagProfCache[cacheKey] = result;
  return result;
}

/** A section's proficiency: the level the teacher set by hand when there is
 * one in view (sectionOverrideInView), else the average of its tags.
 *
 * A level set by hand stands on its own. It applies whether or not the
 * section has scored work under it, in all work and in returned grades alike
 * (Colin, 2026-11-09: "Show the hand-set level now"; DECISIONS, "Student
 * page build rulings" 14). So it counts in the folder and the overall like
 * any other section's level. It is not evidence: the section's evidence
 * count, trend, growth and calculated level (getSectionProficiencyRaw) still
 * say there is none, and it never touches the course % or letter, which come
 * from the work itself.
 * @param {string} cid - Course ID
 * @param {string} studentId - Student ID
 * @param {string} sectionId - Section ID
 * @returns {number} Proficiency level (0-4), or 0 with no evidence and no level set by hand
 */
export function getSectionProficiency(cid, studentId, sectionId) {
  const section = _getSectionById(cid, sectionId);
  if (!section) return 0;
  const override = sectionOverrideInView(cid, studentId, sectionId);
  if (override) return override.level;
  return getSectionProficiencyRaw(cid, studentId, sectionId);
}

/** The teacher's override for a section when it applies to the grade in
 * view: always for the year so far; for a report, only when the override's
 * date is on or before the report's end (an undated override applies
 * everywhere). Null otherwise (DECISIONS, Reporting periods 4).
 * @param {string} cid
 * @param {string} studentId
 * @param {string} sectionId
 */
export function sectionOverrideInView(cid, studentId, sectionId) {
  const override = getSectionOverride(cid, studentId, sectionId);
  if (!override || !(override.level > 0)) return null;
  const t = _activeTerm[cid];
  const d = override.date ? String(override.date).slice(0, 10) : '';
  if (t && t.endsOn && d && d > t.endsOn) return null;
  return override;
}

/** Calculate section proficiency ignoring any teacher overrides, for use in override UI display.
 * @param {string} cid - Course ID
 * @param {string} studentId - Student ID
 * @param {string} sectionId - Section ID
 * @returns {number} Calculated proficiency level (0-4), or 0 if no evidence
 */
export function getSectionProficiencyRaw(cid, studentId, sectionId) {
  const section = _getSectionById(cid, sectionId);
  if (!section) return 0;
  const profs = section.tags
    .map((/** @type {CalcEntry} */ t) => getTagProficiency(cid, studentId, t.id))
    .filter((/** @type {number} */ p) => p > 0);
  if (profs.length === 0) return 0;
  return profs.reduce((/** @type {number} */ a, /** @type {number} */ b) => a + b, 0) / profs.length;
}

/** Get the teacher override for a section, if one exists.
 * @param {string} cid - Course ID
 * @param {string} studentId - Student ID
 * @param {string} sectionId - Section ID
 * @returns {?{level: number, reason: string, date: string, calculated: number}} Override object or null
 */
export function getSectionOverride(cid, studentId, sectionId) {
  const overrides = getOverrides(cid);
  return overrides[studentId]?.[sectionId] || null;
}

/** Set or clear a teacher override for a section's proficiency level.
 * @param {string} cid - Course ID
 * @param {string} studentId - Student ID
 * @param {string} sectionId - Section ID
 * @param {number} level - Override proficiency level (0 to clear)
 * @param {string} reason - Justification for the override
 * @returns {void}
 */
export function setSectionOverride(cid, studentId, sectionId, level, reason) {
  const overrides = getOverrides(cid);
  if (!overrides[studentId]) overrides[studentId] = {};
  if (level > 0 && reason) {
    const raw = getSectionProficiencyRaw(cid, studentId, sectionId);
    overrides[studentId][sectionId] = {
      level: level,
      reason: reason,
      date: typeof courseToday === 'function' ? courseToday(cid) : new Date().toISOString().slice(0, 10),
      // 0 when the section has no scored work: nothing was calculated.
      calculated: _oneDecimal(raw),
    };
  } else {
    delete overrides[studentId][sectionId];
    if (Object.keys(overrides[studentId]).length === 0) delete overrides[studentId];
  }
  saveOverrides(cid, overrides);
  if (window.v2 && _isUuid && _isUuid(studentId)) {
    if (level > 0 && reason) window.v2.saveSectionOverride(studentId, sectionId, level, reason);
    else window.v2.clearSectionOverride(studentId, sectionId);
  }
}

/** Calculate the averaged proficiency for a competency group.
 * @param {string} cid - Course ID
 * @param {string} studentId - Student ID
 * @param {string} groupId - Competency group ID
 * @returns {number} Group proficiency (0-4), or 0 if no evidence
 */
export function getGroupProficiency(cid, studentId, groupId) {
  const grouped = getGroupedSections(cid);
  const gi = grouped.groups.find((/** @type {CalcSection} */ g) => g.group.id === groupId);
  if (!gi || gi.sections.length === 0) return 0;
  const profs = gi.sections
    .map((/** @type {CalcSection} */ s) => getSectionProficiency(cid, studentId, s.id))
    .filter((/** @type {number} */ p) => p > 0);
  if (profs.length === 0) return 0;
  return profs.reduce((/** @type {number} */ a, /** @type {number} */ b) => a + b, 0) / profs.length;
}

/** Calculate overall proficiency — group-aware when competency groups exist.
 * Each group's sections are averaged into a single value; ungrouped sections count individually.
 * @param {string} cid - Course ID
 * @param {string} studentId - Student ID
 * @returns {number} Overall proficiency (0-4), or 0 if no evidence
 */
export function getOverallProficiency(cid, studentId) {
  return rollUpSectionLevels(cid, function (sec) {
    return getSectionProficiency(cid, studentId, sec.id);
  });
}

/* "Folders Count as One" (course.folders_count_as_one): on by default, a
   class averages each folder first and counts it as one competency. Off,
   the overall is the plain mean of every competency. */
/**
 * @param {string} cid
 */
export function getFoldersCountAsOne(cid) {
  var cc = (typeof getCourseConfig === 'function' && getCourseConfig(cid)) || {};
  return cc.foldersCountAsOne !== false;
}

/* Whether a folder is averaged first in the overall: the class counts
   folders as one and the folder's own "Counts as One"
   (competency_group.counts_as_one) is on. Both default on. */
/**
 * @param {string} cid
 * @param {CalcSection | string} groupOrId
 */
export function folderCountsAsOne(cid, groupOrId) {
  if (!getFoldersCountAsOne(cid)) return false;
  var group = groupOrId;
  if (typeof groupOrId === 'string') {
    group = (typeof getCompetencyGroupById === 'function' && getCompetencyGroupById(cid, groupOrId)) || null;
  }
  return !group || /** @type {CalcSection} */ (group).countsAsOne !== false;
}

/* The note a teacher view shows beside a folder's average when that
   folder isn't counted as one, so its average isn't read as part of the
   overall. Empty when it is. */
/**
 * @param {string} cid
 * @param {CalcSection | string} groupOrId
 */
export function folderAverageNote(cid, groupOrId) {
  return folderCountsAsOne(cid, groupOrId) ? '' : 'Each competency counts on its own.';
}

/* "Each Course Counts Equally" (course.courses_count_equally): off by
   default. On, a combined class rolls up each course (subject) on its own
   and averages the courses, so a course with more competencies or folders
   doesn't outweigh the other. Only matters with two or more courses. */
/**
 * @param {string} cid
 */
export function getCoursesCountEqually(cid) {
  var cc = (typeof getCourseConfig === 'function' && getCourseConfig(cid)) || {};
  return cc.coursesCountEqually === true;
}

/* The courses (subjects) that hold competencies, in learning-map order. */
/**
 * @param {string} cid
 */
export function courseSubjectIds(cid) {
  /** @type {any[]} */
  var ids = [];
  getSections(cid).forEach(function (/** @type {CalcSection} */ sec) {
    if (sec.subject && ids.indexOf(sec.subject) < 0) ids.push(sec.subject);
  });
  return ids;
}

/* An overall level from a level per competency, rolled up as
   getOverallProficiency does: with no groups, the mean of the competencies;
   with groups, one mean per folder that counts as one, plus each other
   competency, then the mean of those. With Folders Count as One off, the
   mean of every competency. With Each Course Counts Equally on and two or
   more courses, each course rolls up that way on its own and the overall
   is the mean of the courses. `levelOf(section)` is 0 for a competency with
   no level, which is left out. A report's "then" column rolls up the same
   way as its "now". */
/**
 * @param {string} cid
 * @param {(sec: CalcSection) => number} levelOf
 */
export function rollUpSectionLevels(cid, levelOf) {
  var mean = function (/** @type {number[]} */ list) {
    var v = list.filter(function (/** @type {number} */ p) {
      return p > 0;
    });
    return v.length
      ? v.reduce(function (/** @type {number} */ a, /** @type {number} */ b) {
          return a + b;
        }, 0) / v.length
      : 0;
  };
  var grouped = getGroupedSections(cid);
  // The roll-up of the competencies `keep` lets through.
  var rollUp = function (/** @type {(sec: CalcSection) => boolean} */ keep) {
    var groups = grouped.groups.map(function (/** @type {CalcSection} */ gi) {
      return { group: gi.group, sections: gi.sections.filter(keep) };
    });
    var hasGroups = groups.some(function (/** @type {CalcSection} */ g) {
      return g.sections.length > 0;
    });
    if (!hasGroups || !getFoldersCountAsOne(cid)) return mean(getSections(cid).filter(keep).map(levelOf));
    /** @type {number[]} */
    var values = [];
    groups.forEach(function (/** @type {CalcSection} */ gi) {
      if (!gi.sections.length) return;
      if (folderCountsAsOne(cid, gi.group)) values.push(mean(gi.sections.map(levelOf)));
      else
        gi.sections.forEach(function (/** @type {CalcSection} */ sec) {
          values.push(levelOf(sec));
        });
    });
    grouped.ungrouped.filter(keep).forEach(function (sec) {
      values.push(levelOf(sec));
    });
    return mean(values);
  };
  var all = function () {
    return true;
  };
  if (getCoursesCountEqually(cid)) {
    var subjects = courseSubjectIds(cid);
    if (subjects.length > 1)
      return mean(
        subjects.map(function (subjectId) {
          return rollUp(function (/** @type {CalcSection} */ sec) {
            return sec.subject === subjectId;
          });
        }),
      );
  }
  return rollUp(all);
}

/** Convert an average proficiency to a letter grade and percentage for PHIL12.
 * @param {number} avgProf - Average proficiency (0-4)
 * @param {string} [cid] - Class, for IE before the course ends
 * @returns {{letter: string | null, pct: number | null}} Letter grade and corresponding percentage
 */
export function calcLetterGrade(avgProf, cid) {
  var pct = levelToPercent(cid, avgProf);
  return { letter: percentageToLetter(pct, cid), pct: pct == null ? null : _oneDecimal(pct) };
}

/** Determine the trend direction for a section by comparing the two most recent summative scores.
 * @param {string} cid - Course ID
 * @param {string} studentId - Student ID
 * @param {string} sectionId - Section ID
 * @returns {'up'|'down'|'flat'} Trend direction
 */
export function getSectionTrend(cid, studentId, sectionId) {
  const section = _getSectionById(cid, sectionId);
  if (!section) return 'flat';
  // Compare the two most recent scored evidence entries for the section.
  /** @type {Score[]} */
  const allScores = [];
  section.tags.forEach((/** @type {CalcEntry} */ tag) => {
    getCountedTagScores(cid, studentId, tag.id)
      .filter(_isScoredEvidence)
      .forEach(s => allScores.push(s));
  });
  if (allScores.length < 2) return 'flat';
  allScores.sort(_evidenceCompare(cid));
  const recent = allScores[allScores.length - 1].score;
  const prev = allScores[allScores.length - 2].score;
  if (recent > prev) return 'up';
  if (recent < prev) return 'down';
  return 'flat';
}

/* How a run of evidence moved, in the words a teacher reads: its first and
   last scored entries by date, compared by the whole level their words name,
   so 3 to 3+ is Proficient both times, no change. { first, last (1–4), dir
   (1 up, -1 down, 0), same (every entry at one level), count }, or null with
   fewer than two. */
/**
 * @param {CalcEntry[] | null | undefined} entries
 */
export function evidenceChange(entries) {
  var list = (entries || [])
    .filter(_isScoredEvidence)
    .slice()
    .sort(function (a, b) {
      return (a.date || '').localeCompare(b.date || '');
    });
  if (list.length < 2) return null;
  var lv = function (/** @type {CalcEntry} */ e) {
    return Math.max(1, Math.min(4, roundLevel(Number(e.score))));
  };
  var first = lv(list[0]);
  var last = lv(list[list.length - 1]);
  return {
    first: first,
    last: last,
    dir: last > first ? 1 : last < first ? -1 : 0,
    same: list.every(function (e) {
      return lv(e) === first;
    }),
    count: list.length,
  };
}

/* A section's evidence that counts toward its level (getCountedTagScores),
   every competency in it together. */
/**
 * @param {string} cid
 * @param {string} studentId
 * @param {string} sectionId
 */
export function sectionCountedEvidence(cid, studentId, sectionId) {
  var section = _getSectionById(cid, sectionId);
  if (!section) return [];
  /** @type {Score[]} */
  var out = [];
  section.tags.forEach(function (/** @type {CalcEntry} */ tag) {
    getCountedTagScores(cid, studentId, tag.id)
      .filter(_isScoredEvidence)
      .forEach(function (s) {
        out.push(s);
      });
  });
  return out.sort(_evidenceCompare(cid));
}

/* Score entries in the order they count in (_evidenceCompare): by date,
   work on one date by _pieceRank, and one piece's scores in the order the
   piece lists what it measures. A sorted copy; the list given is left as it
   is. For a screen that lists a student's evidence, so the order never rests
   on where an entry is stored: re-entering a score moves it to the end of
   the score list, and a returned grade cleared since goes to the end of the
   student's returned grades (GradeState.returnedScores). Two entries under
   one key of one piece keep the order given. It orders; it changes no score. */
/**
 * @param {string} cid
 * @param {CalcEntry[] | null | undefined} entries
 */
export function inCountingOrder(cid, entries) {
  return (entries || []).slice().sort(_evidenceCompare(cid));
}

/** Count the number of scored evidence entries across all tags in a section.
 * @param {string} cid - Course ID
 * @param {string} studentId - Student ID
 * @param {string} sectionId - Section ID
 * @returns {number} Total evidence count
 */
export function getSectionEvidenceCount(cid, studentId, sectionId) {
  const section = _getSectionById(cid, sectionId);
  if (!section) return 0;
  let count = 0;
  section.tags.forEach((/** @type {CalcEntry} */ tag) => {
    count += getTagScores(cid, studentId, tag.id).filter(_isScoredEvidence).length;
  });
  return count;
}

/** Get focus areas: tags with no evidence or the lowest proficiency for a student.
 * @param {string} cid - Course ID
 * @param {string} studentId - Student ID
 * @param {number} [maxItems=3] - Maximum number of focus areas to return
 * @returns {Array<{tag: Object, prof: number, section: Object}>} Sorted array of weakest tags
 */
export function getFocusAreas(cid, studentId, maxItems) {
  const tags = getAllTags(cid);
  const scored = tags.map((/** @type {CalcEntry} */ t) => ({
    tag: t,
    prof: getTagProficiency(cid, studentId, t.id),
    section: getSectionForTag(cid, t.id),
  }));
  // The student's weakest assessed competencies, lowest first. Ones nobody
  // has assessed yet are the same for every student in the class and say
  // nothing about this one, so they are left out (Step 4 sweep, Nov 3).
  return scored
    .filter((/** @type {{ prof: number }} */ x) => x.prof > 0)
    .sort((/** @type {{ prof: number }} */ a, /** @type {{ prof: number }} */ b) => a.prof - b.prof)
    .slice(0, maxItems || 3);
}

/** Calculate the percentage of tags that have at least one scored evidence entry.
 * @param {string} cid - Course ID
 * @param {string} studentId - Student ID
 * @returns {number} Completion percentage (0-100)
 */
export function getCompletionPct(cid, studentId) {
  const tags = getAllTags(cid);
  if (tags.length === 0) return 0;
  const covered = tags.filter((/** @type {CalcEntry} */ t) => {
    const scores = getTagScores(cid, studentId, t.id);
    return scores.some(_isScoredEvidence);
  }).length;
  return Math.round((covered / tags.length) * 100);
}

/** Render an SVG completion ring showing a percentage value.
 * @param {number} pct - Percentage to display (0-100)
 * @param {string} [color] - CSS color for the ring stroke, defaults to --active
 * @returns {string} HTML string containing the SVG ring element
 */
export function completionRing(pct, color) {
  const r = 22,
    c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  return `<div class="completion-ring">
    <svg width="56" height="56" viewBox="0 0 56 56">
      <circle cx="28" cy="28" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="5"/>
      <circle cx="28" cy="28" r="${r}" fill="none" stroke="${color || 'var(--active)'}" stroke-width="5" stroke-dasharray="${c}" stroke-dashoffset="${offset}" stroke-linecap="round"/>
    </svg>
    <div class="completion-ring-text">${pct}%</div>
  </div>`;
}

/* How this class works out a competency level from a student's scores, in
   plain words ("Most recent score", "Decaying average: newer work counts
   more (65%)"). The same method and decay weight getTagProficiency uses. */
/**
 * @param {string} cid
 */
export function describeCalcMethod(cid) {
  var cc = getCourseConfig(cid) || {};
  var course = (typeof COURSES !== 'undefined' && COURSES && COURSES[cid]) || {};
  var method = cc.calcMethod || course.calcMethod || 'average';
  var dw = cc.decayWeight != null ? cc.decayWeight : course.decayWeight || 0.65;
  var n = getRecentScoreLimit(cid);
  var of = n ? ' of the last ' + n + ' scores' : '';
  switch (method) {
    case 'highest':
      return 'Highest score' + of;
    case 'average':
      return n ? 'Average' + of : 'Average of all scores';
    case 'median':
      return 'Median score' + of;
    case 'mode':
      return 'Most common score' + of;
    case 'decayingAvg': {
      var pct = Math.round(Math.max(0.01, Math.min(1, Number(dw) || 0.65)) * 100);
      return 'Decaying average' + of + ': newer work counts more (' + pct + '%)';
    }
    default:
      return 'Most recent score';
  }
}

/* ── Growth Sparkline Data ────────────────────────────────── */
/** Build chronological growth data for a section by calculating running proficiency at each score date.
 * @param {string} cid - Course ID
 * @param {string} studentId - Student ID
 * @param {string} sectionId - Section ID
 * @returns {Array<{date: string, prof: number}>} Chronologically sorted proficiency snapshots
 */
export function getSectionGrowthData(cid, studentId, sectionId) {
  const section = _getSectionById(cid, sectionId);
  if (!section) return [];
  const cc = getCourseConfig(cid);
  const course = COURSES[cid];
  const method = cc.calcMethod || course.calcMethod || 'average';
  const dw = cc.decayWeight != null ? cc.decayWeight : course.decayWeight || 0.65;

  // Collect all scored evidence across all tags in this section.
  /** @type {any[]} */
  const allScores = [];
  section.tags.forEach((/** @type {CalcEntry} */ tag) => {
    getCountedTagScores(cid, studentId, tag.id)
      .filter(_isScoredEvidence)
      .forEach(s => allScores.push({ ...s, _tagId: tag.id }));
  });
  if (allScores.length === 0) return [];

  // Get unique dates sorted chronologically
  const dates = [...new Set(allScores.map(s => s.date))].sort();

  // Build opts for calcProficiency (matching getTagProficiency pattern)
  const cw = getCategoryWeights(cid);
  const aw = _getAW(cid);
  const opts = {
    categoryWeights: cw,
    assessmentWeights: aw,
    recentLimit: getRecentScoreLimit(cid),
    getScoreBucket: _assessmentScoreBucket(cid),
  };

  // Sort allScores once by date, then use a running pointer — O(n) instead of O(n²).
  // For each date, advance the pointer to include all scores up to that date,
  // accumulating them into a per-tag Map so grouping is also O(1) per score.
  // Same-date work on one competency is already in counting order here
  // (getTagScores), and this sort keeps it.
  allScores.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const runningByTag = new Map(section.tags.map((/** @type {CalcEntry} */ t) => [t.id, []]));
  let ri = 0;

  /** @type {any[]} */
  const points = [];
  dates.forEach(date => {
    // Advance running pointer: include all scores with date <= current date
    while (ri < allScores.length && allScores[ri].date <= date) {
      const s = allScores[ri++];
      const bucket = runningByTag.get(s._tagId);
      if (bucket) bucket.push(s);
    }
    // Calc each tag's proficiency from its accumulated scores
    /** @type {number[]} */
    const tagProfs = [];
    section.tags.forEach((/** @type {CalcEntry} */ tag) => {
      const tagScores = runningByTag.get(tag.id);
      if (tagScores && tagScores.length > 0) {
        tagProfs.push(calcProficiency(tagScores, method, dw, opts));
      }
    });
    if (tagProfs.length > 0) {
      const avg = tagProfs.reduce((a, b) => a + b, 0) / tagProfs.length;
      points.push({ date, prof: avg });
    }
  });
  return points;
}

/* ── Showing grades the way the class is set to grade ─────────────────
   A class grades by Proficiency (levels out of 4), Letter (letter grade and
   course %), or Both. Every screen shows grades through these helpers, so a
   class reads the same everywhere:
   - a student's overall grade: "3.0", "B 82%", or "3.0 · B 82%";
   - a competency, group or class average: "2.8", "70%" (level ÷ 4, the
     course's rule for a level as a %), or "2.8 · 70%".
   `level` (1-4) picks the colour; a % uses the band its letter falls in
   (A 4, B 3, C+ and C 2, C- and F 1). */
/**
 * @param {string} cid
 */
export function courseGradeMode(cid) {
  var course = (typeof COURSES !== 'undefined' && COURSES[cid]) || {};
  if (course.gradingSystem === 'letter') return 'letter';
  if (course.gradingSystem === 'both') return 'both';
  return 'proficiency';
}

/**
 * @param {number} pct
 */
export function _percentLevel(pct) {
  for (var i = 0; i < BC_LETTER_BANDS.length; i++) {
    if (_onPaper(pct) >= BC_LETTER_BANDS[i].min) return BC_LETTER_BANDS[i].level;
  }
  return 1;
}

/* A level from 0 to 4 as the class shows it; `empty` (default "—") when
   there is none. */
/**
 * @param {string} cid
 * @param {number | null | undefined} value
 * @param {string} [empty]
 */
export function formatLevel(cid, value, empty) {
  if (!(/** @type {number} */ (value) > 0)) return empty === undefined ? '\u2014' : empty;
  return _levelAtPercent(cid, /** @type {number} */ (value), /** @type {number} */ (levelToPercent(cid, value)));
}

/* A level as the class shows it, with the percent it is shown as. */
/**
 * @param {string} cid
 * @param {number} value
 * @param {number} percent
 */
export function _levelAtPercent(cid, value, percent) {
  var mode = courseGradeMode(cid);
  var num = _figureText(value);
  var pct = _wholePercent(percent) + '%';
  if (mode === 'letter') return pct;
  if (mode === 'both') return num + ' \u00B7 ' + pct;
  return num;
}

/* How full a bar for a level from 0 to 4 is, 0–100, so it agrees with the
   figure beside it (formatLevel): the % the level counts as (Counts As) in a
   Letter or Both class, level ÷ 4 in a Proficiency class. */
/**
 * @param {string} cid
 * @param {number | null | undefined} value
 */
export function levelBarPercent(cid, value) {
  if (!(/** @type {number} */ (value) > 0)) return 0;
  var v = Math.min(4, Number(value));
  if (courseGradeMode(cid) === 'proficiency') return (v / 4) * 100;
  return Math.min(100, levelToPercent(cid, v));
}

/* A level from 0 to 4 as a figure, "3.3", for a block that prints the
   score out of 4 whatever the class's grading style; `empty` when there is
   none. The one place a level is rounded to a decimal. */
/**
 * @param {any} value
 * @param {string} [empty]
 */
export function levelFigure(value, empty) {
  if (!(value > 0)) return empty === undefined ? '\u2014' : empty;
  return _figureText(value);
}

/* The change between two printed figures, so 3.1 to 3.0 reads "−0.1";
   "—" when either side has no level. */
/**
 * @param {any} before
 * @param {any} after
 */
export function levelChange(before, after) {
  if (!(before > 0 && after > 0)) return '\u2014';
  var d = Math.round(_onPaper(after * 10)) - Math.round(_onPaper(before * 10));
  return (d > 0 ? '+' : d < 0 ? '\u2212' : '') + (Math.abs(d) / 10).toFixed(1);
}

/* The change between two levels as the class reads it: levels for a
   Proficiency or Both class ("+0.2", levelChange), points of a percent for a
   Letter class ("+5%", each level's percent rounded first, as formatLevel
   prints it). "—" when either side has no level. */
/**
 * @param {string} cid
 * @param {any} before
 * @param {any} after
 */
export function levelChangeAs(cid, before, after) {
  if (courseGradeMode(cid) !== 'letter') return levelChange(before, after);
  if (!(before > 0 && after > 0)) return '\u2014';
  var d = _wholePercent(levelToPercent(cid, after)) - _wholePercent(levelToPercent(cid, before));
  return (d > 0 ? '+' : d < 0 ? '\u2212' : '') + Math.abs(d) + '%';
}

/* A level printed as the teacher chose rather than as the class shows it:
   'percent' gives "75%" (the percent the level counts as in the class),
   anything else the proficiency, "3.0". The printed grade sheet's Scores
   choice. */
/**
 * @param {string | null | undefined} cid
 * @param {any} value
 * @param {string} [as]
 * @param {string} [empty]
 */
export function formatLevelAs(cid, value, as, empty) {
  if (!(value > 0)) return empty === undefined ? '\u2014' : empty;
  if (as === 'percent')
    return _wholePercent(/** @type {number} */ (levelToPercent(/** @type {string} */ (cid), value))) + '%';
  return _figureText(value);
}

/* A points score with the total it is out of, "8 / 9" (a student's own total, pointsOwnTotal); the score alone
   with no total. */
/**
 * @param {number | null | undefined} points
 * @param {number | null | undefined} outOf
 */
export function formatPointsOutOf(points, outOf) {
  return formatPoints(points) + (Number(outOf) > 0 ? ' / ' + formatPoints(outOf) : '');
}

/* One student's points score as the class reads it, out of their own total, or `outOf` when given (a quiz's
   suggestion's own total, null for the piece's): { score: '8', outOf: '9', percent: '89%', text: '8 / 9 · 89%' }. */
/** @param {string} cid @param {string} sid @param {any} assessment @param {number} points @param {number | null} [outOf] */
export function studentPointsReading(cid, sid, assessment, points, outOf) {
  const total =
    (outOf === undefined ? pointsPossibleFor(cid, sid, assessment) : outOf || pieceTotal(assessment)) || 100;
  const percent = formatPointsPercent(points, total);
  return {
    score: formatPoints(points),
    outOf: formatPoints(total),
    percent: percent,
    text: formatPointsOutOf(points, total) + ' \u00B7 ' + percent,
  };
}

/* A points score as a % of the assessment's most, "90%". */
/**
 * @param {number | null | undefined} points
 * @param {number | null | undefined} maxPoints
 */
export function formatPointsPercent(points, maxPoints) {
  var max = Number(maxPoints) || 100;
  return _wholePercent((Number(points) / max) * 100) + '%';
}

/* What one gradebook cell shows: one student on one assessment, as the Scores view draws it and the printed
   grade sheet prints it. Work is missing only when it is labelled Missing (status 'NS'), whatever its due date;
   an empty cell past its due date is still kind 'none'.

   Returns { kind, value, level, text, status, late, mark, outOfRange }:
   - kind 'status': Not submitted or Excused replaces the score (status 'NS'
     or 'EXC', text the same).
   - kind 'complete': a Complete/Incomplete mark (mark 'complete' or
     'incomplete', value 1 or 0, text ✓ or ✗).
   - kind 'points' or 'level': a score; value is the points or the level
     (with its ±), level the 1-4 band the cell's colour comes from, text
     through formatPoints or formatLevel. A level also has percent and
     percentText ("87%"), the % the piece counts as in its category, so a
     piece alone in its category shows the category's %: rubric work its
     criteria's percents by weight (Colin, 2026-11-03), other work the % its
     level counts as. text uses that %.
   - kind 'none': no score yet, text '—'.
   `late` is true when the cell is marked Late (it keeps its score). `outOf` is a points score's own total for the
   student (pointsOwnTotal; 8 / 9), or null for the piece's. `ignoreStatus`: the score kept under Missing or Excused. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {CalcAssessment} assessment
 * @param {boolean} [ignoreStatus]
 */
export function assessmentCellValue(cid, sid, assessment, ignoreStatus) {
  var a = assessment;
  var entries = _scoreRead.scores(cid)[sid] || [];
  var tagScores = scoreTagIds(a, cid)
    .map(function (/** @type {string} */ tid) {
      // An Overall level shows only when it stands alone, as it counts.
      if (isUnlinkedTag(tid) && !_overallStandsAlone(entries, a.id)) return 0;
      var entry = entries.find(function (/** @type {CalcEntry} */ e) {
        return e.assessmentId === a.id && e.tagId === tid;
      });
      return entry ? scoreModValue(entry) : 0;
    })
    .filter((/** @type {number} */ v) => v > 0);
  var val =
    tagScores.length > 0
      ? tagScores.reduce(function (/** @type {number} */ x, /** @type {number} */ y) {
          return x + y;
        }, 0) / tagScores.length
      : 0;
  // Rubric work counts each criterion once, at its weight.
  var rubricVal = getRubricAssessmentScore(cid, a, entries);
  if (rubricVal !== undefined) val = rubricVal || 0;
  var isPoints = isPointsScored(a);
  var isComplete = isCompletionScored(a);
  // A points 0 is a score; on proficiency work 0 is none.
  var pointsVal = isPoints && !isComplete ? _scoreRead.pointsScore(cid, sid, a) : null;
  if (pointsVal != null) val = pointsVal;
  var status = ignoreStatus ? null : _scoreRead.status(cid, sid, a.id);
  var out = /** @type {CalcCell} */ ({
    kind: 'none',
    value: 0,
    level: 0,
    text: '—',
    status: status || null,
    late: status === 'LATE',
    mark: /** @type {string | null} */ (null),
    outOfRange: false,
    outOf: pointsVal != null ? pointsOwnTotal(cid, sid, a) : null,
  });
  if (status === 'NS' || status === 'EXC') {
    out.kind = 'status';
    out.value = val;
    // Missing work shows as M; the stored status stays 'NS'.
    out.text = status === 'NS' ? 'M' : status;
    return out;
  }
  // A DIBELS benchmark shows the latest window's reading level, as a word;
  // it is never a score and never missing as 0.
  if (isDibelsScored(a)) {
    out.kind = 'dibels';
    // Typed as a cast: it is set inside the callback below, which a plain type would not see.
    var latest = /** @type {{ period: string, level: string | null } | null} */ (null);
    ['eoy', 'moy', 'boy'].some(function (p) {
      var row = typeof getDibelsScore === 'function' ? _scoreRead.dibels(cid, sid, a.id, p) : null;
      if (row && row.orfWrc != null) latest = { period: p, level: dibelsLevel('orf', p, row.orfWrc) };
      return !!latest;
    });
    if (latest && latest.level) {
      out.text = DIBELS_LEVELS[/** @type {keyof typeof DIBELS_LEVELS} */ (latest.level)].label;
      out.dibels = latest;
    }
    return out;
  }
  var mark = isComplete ? _scoreRead.completionMark(cid, sid, a) : null;
  if (mark) {
    out.kind = 'complete';
    out.mark = mark;
    out.value = mark === 'complete' ? 1 : 0;
    out.text = mark === 'complete' ? '✓' : '✗';
    return out;
  }
  if (val > 0 || pointsVal != null) {
    out.kind = isPoints ? 'points' : 'level';
    out.value = val;
    out.level =
      pointsVal != null ? pointsToProf(val, out.outOf || pieceTotal(a) || 100, _scaleOf(cid)) : roundLevel(val);
    out.outOfRange = isScoreOutOfRange(a, val, out.outOf);
    if (isPoints) {
      out.text = formatPoints(val);
      return out;
    }
    var own = rubricVal !== undefined ? getAssessmentGroupPercentage(cid, sid, [a]) : null;
    out.percent = own && own.pct != null ? own.pct : levelToPercent(cid, val);
    out.percentText = _wholePercent(/** @type {number} */ (out.percent)) + '%';
    out.text = _levelAtPercent(cid, val, /** @type {number} */ (out.percent));
    return out;
  }
  return out;
}

/* The proficiency word shown under a level ("Proficient"). Letter classes
   don't use proficiency words. */
/**
 * @param {string} cid
 * @param {any} value
 */
export function levelWord(cid, value) {
  if (!(value > 0) || courseGradeMode(cid) === 'letter') return '';
  return PROF_LABELS[/** @type {0 | 1 | 2 | 3 | 4} */ (roundLevel(value))] || '';
}

/* A student's or competency's level (an average) as the class describes it
   on its own: the proficiency word, or the level's % in a Letter class,
   which doesn't use proficiency words. `empty` (default '') with no level.
   One assessment's score keeps its level name (scoreLevelText). */
/**
 * @param {string} cid
 * @param {any} value
 * @param {string} [empty]
 */
export function levelText(cid, value, empty) {
  if (!(value > 0)) return empty === undefined ? '' : empty;
  return levelWord(cid, value) || formatLevel(cid, value);
}

/* ── What a student or family reads for a level ──────────────────
   DECISIONS, "Student-facing levels are proficiencies" (2026-11-12). Colin:
   "students don't see numbers-as-proficiencies. they only see the
   proficiency, because teachers may override it." Everything printed for,
   sent to or shown to a student or family reads a level through these:
   - a Proficiency class: the proficiency only ("Proficient"), never "3.2",
     "3.2 / 4" or "out of 4";
   - a Both class: the proficiency and the percent ("Proficient · 80%");
   - a Letter class: exactly what formatLevel and studentGradeSummary give,
     the provincial order for grades 10 to 12.
   They only format. Each takes a level calc.js has already worked out (a
   teacher's override is in getSectionProficiency, the folder and the
   overall), and the word is levelWord's or nearestScoreLevelName's, so it
   follows "a level reads as it is printed". No grade changes by any amount.
   Teacher screens keep their figures (formatLevel). */

/* An average (a student's, a competency's, a folder's), as a student reads
   it: the proficiency word; with its % in a Both class; the % in a Letter
   class (formatLevel). `empty` (default "—") with none. */
/**
 * @param {string} cid
 * @param {any} value
 * @param {string} [empty]
 */
export function studentLevelText(cid, value, empty) {
  if (!(value > 0)) return empty === undefined ? '—' : empty;
  var mode = courseGradeMode(cid);
  if (mode === 'letter') return formatLevel(cid, value);
  var word = levelWord(cid, value);
  if (mode === 'both') return word + ' · ' + _wholePercent(levelToPercent(cid, value)) + '%';
  return word;
}

/* One piece of work's mark on a level, as a student reads it: the level
   with its + or − (nearestScoreLevelName, as the grader names it,
   "Proficient +"); in a Both class with the piece's % (`percentText`, else
   the % its level counts as); a Letter class's %, as before. `empty`
   (default "—") with none. Points and Complete/Incomplete work keep their
   own wording (Colin, 2026-11-12: "points and complete/incomplete should
   remain as is"). */
/**
 * @param {string} cid
 * @param {any} value
 * @param {string | null | undefined} percentText
 * @param {string} [empty]
 */
export function studentMarkText(cid, value, percentText, empty) {
  if (!(value > 0)) return empty === undefined ? '—' : empty;
  var mode = courseGradeMode(cid);
  var pct = percentText || _wholePercent(levelToPercent(cid, value)) + '%';
  if (mode === 'letter') return pct;
  var name = nearestScoreLevelName(value);
  return mode === 'both' ? name + ' · ' + pct : name;
}

/* The change between two levels as a student reads it, in words: "↑ Up",
   "↓ Down" or "Same", by the proficiency each reads as (the whole level its
   word comes from), so no figure shows. A Letter class keeps
   levelChangeAs's % ("+5%"). "—" when either side has no level. */
/**
 * @param {string} cid
 * @param {any} before
 * @param {any} after
 */
export function studentLevelChange(cid, before, after) {
  if (!(before > 0 && after > 0)) return '—';
  if (courseGradeMode(cid) === 'letter') return levelChangeAs(cid, before, after);
  var d = _wordLevel(after) - _wordLevel(before);
  return d > 0 ? '↑ Up' : d < 0 ? '↓ Down' : 'Same';
}

/* A student's overall grade as a student or family reads it: { text,
   level }. A Proficiency class: the proficiency word; a Both class: the
   word and the letter and % ("Proficient · B 82%"); a Letter class:
   studentGradeSummary as it is. The overall is getOverallProficiency's,
   the teacher's overrides in it. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string | null} [termId]
 */
export function studentGradeText(cid, sid, termId) {
  var summary = studentGradeSummary(cid, sid, termId);
  var mode = courseGradeMode(cid);
  if (mode === 'letter') return summary;
  var b = studentGradeBadges(cid, sid, termId);
  var word = b.prof ? levelWord(cid, getOverallProficiency(cid, sid)) : '';
  var parts = [word, mode === 'both' && b.letter ? b.letter.text : ''].filter(Boolean);
  return { text: parts.join(' · '), level: summary.level };
}

/* A group grade (assessmentGroupGrade: a category's) as a student reads
   it: the word; the word and the letter and % in a Both class; its own
   text in a Letter class. '' with none. */
/**
 * @param {string} cid
 * @param {any} g
 */
export function studentGroupGradeText(cid, g) {
  if (!g) return '';
  var mode = courseGradeMode(cid);
  if (mode === 'letter') return g.text || '';
  var word = g.prof > 0 ? levelWord(cid, g.prof) : '';
  return [word, mode === 'both' ? g.letter : ''].filter(Boolean).join(' · ');
}

/* How full a bar for a level is (0–100) on a page a student reads: in a
   Proficiency class by whole proficiency (a quarter a level), so its
   length never shows the figure behind the word; levelBarPercent in a
   Letter or Both class, whose % is printed beside it. */
/**
 * @param {string} cid
 * @param {any} value
 */
export function studentLevelBarPercent(cid, value) {
  if (!(value > 0)) return 0;
  if (courseGradeMode(cid) !== 'proficiency') return levelBarPercent(cid, value);
  return _wordLevel(value) * 25;
}

/* A level placed on a chart a student reads: the step it is named by (a
   whole level, a + or − a third of one), as nearestScoreLevelName names
   it, so a dot's height says no more than its name. */
/**
 * @param {any} value
 */
export function studentLevelStep(value) {
  if (!(value > 0)) return 0;
  var near = _nearestStep(value);
  return near.level + normalizeScoreMod(near.level, near.mod) * SCORE_MOD_STEP;
}

/* ── What a report prints for the grade ──────────────────────────
   Per student and report, the teacher can report something other than the
   letter (term_rating.reporting_basis; Generate plan PR 3, approved by
   Colin on 2026-10-30): 'ie' prints IE in place of the letter and %, and
   'language_goals' or 'iep_goals' print no letter and no %. Only in Letter
   and Both classes (grades 10–12); a Proficiency class always shows its
   proficiency. 'grade', a missing value (a server without the column) and
   anything unknown are the grade as calculated, IE under 50% included. */
export var REPORTING_BASES = ['grade', 'ie', 'language_goals', 'iep_goals'];
/** @type {Record<string, string>} */
export var REPORTING_BASIS_TEXT = {
  ie: 'IE',
  language_goals: 'No Letter Grade',
  iep_goals: 'No Letter Grade',
};
/* The line under "No Letter Grade" on the report and the review screen. */
export var REPORTING_BASIS_NOTE = {
  ie: 'Insufficient Evidence',
  language_goals: 'Assessed on language goals',
  iep_goals: 'Assessed on IEP goals',
};

/* The report's id for a term ('term-2'), from an id or an ordinal. */
/**
 * @param {CalcEntry | string | null | undefined} term
 */
export function _reportTermId(term) {
  if (term == null || term === '') return null;
  var m = String(term).match(/(\d+)$/);
  return m ? 'term-' + Number(m[1]) : null;
}

/**
 * The basis a student's report for one term (`termId` 'term-N' or N) prints.
 * @param {string} cid
 * @param {string} sid
 * @param {string | null} termId
 */
export function reportingBasis(cid, sid, termId) {
  var id = _reportTermId(termId);
  if (!id || courseGradeMode(cid) === 'proficiency') return 'grade';
  var r = typeof getStudentTermRating === 'function' ? getStudentTermRating(cid, sid, id) : null;
  var b = r && r.reportingBasis;
  return REPORTING_BASES.indexOf(b) > 0 ? b : 'grade';
}

/**
 * The report the gradebook's grade follows: the term in view ('term-2'), none in All Time.
 * @param {string} cid
 */
export function viewedReportTerm(cid) {
  var t = _activeTerm[cid];
  return t ? 'term-' + t.ordinal : null;
}

/* A student's overall grade in parts: `prof` (the level out of 4) unless the
   class is Letter, `letter` (letter and %) unless it is Proficiency. Each is
   null when the student has nothing to show yet. With `termId` (a report,
   'term-N'), the letter follows that report's reporting basis: IE, or "No
   Letter Grade" for language or IEP goals, each with no %, and `basis` set. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string | null} [termId]
 */
export function studentGradeBadges(cid, sid, termId) {
  var mode = courseGradeMode(cid);
  /** @type {{ prof: GradeBadge | null, letter: GradeBadge | null }} */
  var out = { prof: null, letter: null };
  if (mode !== 'letter') {
    var overall = getOverallProficiency(cid, sid);
    if (overall > 0) out.prof = { text: _figureText(overall), level: roundLevel(overall) };
  }
  if (mode !== 'proficiency') {
    var lg = getCourseLetterData(cid, sid);
    if (lg && lg.R != null)
      out.letter = {
        text: (lg.S ? lg.S + ' ' : '') + lg.R + '%',
        grade: lg.S || '',
        pct: lg.R + '%',
        level: _percentLevel(lg.R),
      };
    var basis = termId ? reportingBasis(cid, sid, termId) : 'grade';
    if (basis !== 'grade') {
      out.letter = {
        text: REPORTING_BASIS_TEXT[basis],
        grade: basis === 'ie' ? 'IE' : '',
        pct: '',
        level: basis === 'ie' ? 1 : 0,
        basis: basis,
      };
    }
  }
  return out;
}

/* A level as its short code: EXT, PRF, DEV or EMG for the level it rounds to (2.67, 3−, is PRF), IE with none. */
/**
 * @param {any} value
 */
export function levelCode(value) {
  if (!(value > 0)) return PROF_CODES[0];
  return PROF_CODES[/** @type {0 | 1 | 2 | 3 | 4} */ (Math.max(1, Math.min(4, roundLevel(value))))];
}

/* One score's level as its code with its + or −, "DEV+", where the whole name would be cut (Colin, Nov 30 2026). */
/**
 * @param {any} level
 * @param {number | string | null | undefined} mod
 */
export function scoreLevelCode(level, mod) {
  return level > 0 && PROF_CODES[/** @type {0 | 1 | 2 | 3 | 4} */ (level)]
    ? PROF_CODES[/** @type {0 | 1 | 2 | 3 | 4} */ (level)] + scoreModSuffix(normalizeScoreMod(level, mod))
    : '';
}

/* The grades beside a name in the roster: studentGradeBadges with the proficiency as its code ("PRF", titled
   "Proficient") instead of the level out of 4, and IC until the student has a score; letter classes as before. */
/**
 * @param {string} cid
 * @param {string} sid
 */
export function studentRosterBadges(cid, sid) {
  var badges = studentGradeBadges(cid, sid);
  /** @type {GradeBadge | null} */
  var prof = null;
  if (courseGradeMode(cid) !== 'letter') {
    var level = badges.prof ? Math.max(1, Math.min(4, badges.prof.level)) : 0;
    prof = { text: levelCode(level), level: level, title: PROF_LABELS[/** @type {0 | 1 | 2 | 3 | 4} */ (level)] };
  }
  return { prof: prof, letter: badges.letter };
}

/* A student's overall grade as one line, and the level its colour comes
   from (the letter's in a Letter class, else the proficiency's). With
   `termId`, the letter follows that report's reporting basis
   (studentGradeBadges). */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string | null} [termId]
 */
export function studentGradeSummary(cid, sid, termId) {
  var b = studentGradeBadges(cid, sid, termId);
  var parts = /** @type {GradeBadge[]} */ ([b.prof, b.letter].filter(Boolean));
  var lead = courseGradeMode(cid) === 'letter' ? b.letter : b.prof || b.letter;
  return {
    text: parts
      .map(function (p) {
        return p.text;
      })
      .join(' \u00B7 '),
    level: lead ? lead.level : 0,
  };
}

/* The figure a student's overall grade sorts by, so a sorted list follows
   the grade shown: the course % in a Letter class, else the overall
   proficiency. null when the student has none yet. */
/**
 * @param {string} cid
 * @param {string} sid
 */
export function studentOverallSortValue(cid, sid) {
  if (courseGradeMode(cid) === 'letter') {
    var lg = getCourseLetterData(cid, sid);
    return lg && lg.R != null ? lg.R : null;
  }
  var overall = getOverallProficiency(cid, sid);
  return overall > 0 ? overall : null;
}

/* The class average of the students' overall grades, as the class shows
   them. */
/**
 * @param {string} cid
 * @param {string[]} studentIds
 */
export function classGradeSummary(cid, studentIds) {
  var mode = courseGradeMode(cid);
  var means = _classGradeMeans(cid, studentIds);
  var parts = [];
  var level = 0;
  if (means.prof != null) {
    parts.push(_figureText(means.prof));
    level = roundLevel(means.prof);
  }
  if (means.pct != null) {
    var pct = _roundPercent(means.pct, getRoundWholePercent(cid) ? 0 : 1);
    parts.push(percentageToLetter(pct, cid) + ' ' + pct + '%');
    if (mode === 'letter') level = _percentLevel(pct);
  }
  return { text: parts.join(' \u00B7 '), level: level };
}

/* The class's mean overall proficiency (`prof`) and mean course % (`pct`),
   each null when the class doesn't show it or nobody has one yet. */
/**
 * @param {string} cid
 * @param {string[]} studentIds
 */
export function _classGradeMeans(cid, studentIds) {
  var mode = courseGradeMode(cid);
  /** @type {number[]} */
  var profs = [];
  /** @type {any[]} */
  var pcts = [];
  (studentIds || []).forEach(function (sid) {
    if (mode !== 'letter') {
      var overall = getOverallProficiency(cid, sid);
      if (overall > 0) profs.push(overall);
    }
    if (mode !== 'proficiency') {
      var lg = getCourseLetterData(cid, sid);
      if (lg && lg.R != null) pcts.push(lg.R);
    }
  });
  /**
   * @param {number[]} list
   */
  function mean(list) {
    return list.length
      ? list.reduce(function (/** @type {number} */ a, /** @type {number} */ b) {
          return a + b;
        }, 0) / list.length
      : null;
  }
  return { prof: mean(profs), pct: mean(pcts) };
}

/* "Report 2": a reporting term by the number the Reports page gives it. */
/**
 * @param {CalcEntry | null | undefined} term
 */
export function reportName(term) {
  return term ? 'Report ' + Number(term.ordinal) : '';
}

/* How the class average moved since the last report, in the grade the
   class shows first (the % in a Letter class, else the proficiency): the
   year to date at the last report's end beside the year to date now (or,
   with a report in view, at its end; Colin, 2026-11-03).
   { text: '\u25B2 0.1', dir: 1, since: 'Report 1' }, dir -1 for down and
   0 (text 'No Change') when it rounds to nothing. Null before the first
   report has ended, or when either has no grades. */
/**
 * @param {string} cid
 * @param {string[]} studentIds
 */
export function classGradeChange(cid, studentIds) {
  var prev = previousReportTerm(cid);
  if (!prev) return null;
  /** @type {'pct' | 'prof'} */
  var key = courseGradeMode(cid) === 'letter' ? 'pct' : 'prof';
  var now = _classGradeMeans(cid, studentIds)[key];
  var before = readAsOfTerm(cid, prev.ordinal, function () {
    return _classGradeMeans(cid, studentIds)[key];
  });
  if (now == null || before == null) return null;
  var diff =
    key === 'pct'
      ? _roundPercent(now, getRoundWholePercent(cid) ? 0 : 1) - _roundPercent(before, getRoundWholePercent(cid) ? 0 : 1)
      : _oneDecimal(now) - _oneDecimal(before);
  diff = _oneDecimal(diff);
  var dir = diff > 0 ? 1 : diff < 0 ? -1 : 0;
  var amount = key === 'pct' ? Math.abs(diff) + '%' : Math.abs(diff).toFixed(1);
  return {
    text: dir === 0 ? 'No Change' : (dir > 0 ? '\u25B2 ' : '\u25BC ') + amount,
    dir: dir,
    since: reportName(prev),
  };
}

/* ── A month ago, and the Next Step (My Learning) ─────────────────────
   GRADE MATH (docs/plans/student-page-build-plan.md S13; for Colin's
   review). "Up from Developing a month ago" sets two of a student's grades
   side by side, both from returned work only:
   - now: the year so far, as My Learning shows it;
   - a month ago: the same calculation, as of the day 30 days before
     `today`, the way a report reads the year to date as of its term's end
     (assessmentInYearToDate): work dated on or before that day counts, work
     dated after it does not, undated work counts in both, and a hand-set
     section level counts from its own date. The class's method, decay,
     most-recent-N, categories and Missing and Excused rules are the ones
     every grade uses; nothing here works a level out itself.
   `today` ('YYYY-MM-DD') is always given by the caller (courseToday(cid)
   on a screen); nothing here reads the clock. */
export var MONTH_AGO_DAYS = 30;

/** The day "a month ago" is, 30 days before `today` ('YYYY-MM-DD'), or null
 * when `today` is not a real day. Work dated on it counts a month ago.
 * @param {string} today
 */
export function monthAgoDate(today) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(today == null ? '' : today));
  if (!m) return null;
  var t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  // 2026-02-30 is no day: Date would roll it on to March 2.
  if (new Date(t).toISOString().slice(0, 10) !== m[0]) return null;
  return new Date(t - MONTH_AGO_DAYS * 86400000).toISOString().slice(0, 10);
}

/* Read something with a class's grades as of one day: the year to date as
   of a term ending that day (assessmentInYearToDate, getTagScores,
   sectionOverrideInView read it as they read a term). What was in view is
   put back after, also when `read` throws. */
/**
 * @param {string} cid
 * @param {any} day
 * @param {() => any} read
 */
export function _readAsOfDate(cid, day, read) {
  var had = Object.prototype.hasOwnProperty.call(_activeTerm, cid);
  var was = _activeTerm[cid];
  _activeTerm[cid] = { ordinal: null, label: '', startsOn: '', endsOn: day, asOf: day };
  try {
    return read();
  } finally {
    if (had) _activeTerm[cid] = was;
    else delete _activeTerm[cid];
  }
}

/* `read()` now and a month ago, on returned work only. { now, then, since }
   or null when `today` is not a day. */
/**
 * @param {string} cid
 * @param {string} today
 * @param {() => any} read
 */
export function _nowAndMonthAgo(cid, today, read) {
  var since = monthAgoDate(today);
  if (!since) return null;
  return withReturnedOnly(function () {
    return readAsOfTerm(cid, null, function () {
      return { now: read(), then: _readAsOfDate(cid, since, read), since: since };
    });
  });
}

/* The whole level a level's word comes from (levelWord), 1 to 4. */
/**
 * @param {number | null | undefined} value
 */
export function _wordLevel(value) {
  return Math.max(1, Math.min(4, roundLevel(value)));
}

/** How one skill (a section of the learning map) has moved in a month, from
 * returned work only. null when there is nothing to compare: nothing
 * returned on it as of a month ago, or no `today`. Otherwise
 * { now, then: the 0–4 levels; from: the level a month ago as the skill
 * shows it (its word, or its % in a Letter class); dir: 1 up, -1 down, 0
 * when it shows the same; since: the day a month ago }.
 * @param {string} cid
 * @param {string} sid
 * @param {string} sectionId
 * @param {string} today
 */
export function skillMonthChange(cid, sid, sectionId, today) {
  var r = _nowAndMonthAgo(cid, today, function () {
    return getSectionProficiency(cid, sid, sectionId);
  });
  // Whatever counted a month ago still counts now, so then > 0 means now > 0.
  if (!r || !(r.then > 0)) return null;
  var letter = courseGradeMode(cid) === 'letter';
  var shown = function (/** @type {number} */ v) {
    return letter ? _wholePercent(levelToPercent(cid, v)) : _wordLevel(v);
  };
  var d = shown(r.now) - shown(r.then);
  return {
    now: r.now,
    then: r.then,
    from: letter ? formatLevel(cid, r.then) : levelWord(cid, r.then),
    dir: d > 0 ? 1 : d < 0 ? -1 : 0,
    since: r.since,
  };
}

/** How a student's overall grade has moved in a month, from returned work
 * only, in the grade My Learning leads with: the overall level's word in a
 * Proficiency class, the letter in a Letter or Both class. null when there
 * is nothing to compare (as skillMonthChange). Otherwise { now, then: the
 * overall level (Proficiency) or the course % as shown (Letter, Both);
 * from: the word or letter a month ago; dir: 1 up, -1 down, 0 when the word
 * or letter is the same; since }.
 * @param {string} cid
 * @param {string} sid
 * @param {string} today
 */
export function gradeMonthChange(cid, sid, today) {
  var byLetter = courseGradeMode(cid) !== 'proficiency';
  var r = _nowAndMonthAgo(cid, today, function () {
    if (!byLetter) return { value: getOverallProficiency(cid, sid) };
    var lg = getCourseLetterData(cid, sid);
    return { value: lg && lg.R != null ? lg.R : null, letter: lg ? lg.S : '' };
  });
  if (!r) return null;
  var now = r.now.value;
  var then = r.then.value;
  if (byLetter ? then == null : !(then > 0)) return null;
  var d = byLetter ? (r.now.letter === r.then.letter ? 0 : now - then) : _wordLevel(now) - _wordLevel(then);
  return {
    now: now,
    then: then,
    from: byLetter ? r.then.letter : levelWord(cid, then),
    dir: d > 0 ? 1 : d < 0 ? -1 : 0,
    since: r.since,
  };
}

/**
 * The overall grade on each day, year to date, on every score: [{ day, value (% or level), level, text, word }].
 * @param {string} cid
 * @param {string} sid
 * @param {string[]} days
 */
export function gradeOverYear(cid, sid, days) {
  var byLetter = courseGradeMode(cid) !== 'proficiency';
  return (days || []).map(function (/** @type {string} */ day) {
    return _readAsOfDate(cid, day, function () {
      var v = getOverallProficiency(cid, sid);
      /** @type {{ R?: number | null, S?: string | null }} */
      var lg = byLetter ? getCourseLetterData(cid, sid) || {} : { R: v > 0 ? v : null };
      var text = lg.R == null ? '' : byLetter ? (lg.S ? lg.S + ' ' : '') + lg.R + '%' : formatLevel(cid, v);
      return { day: day, value: lg.R == null ? null : lg.R, level: v, text: text, word: levelWord(cid, v) };
    });
  });
}

/** Which level's Next Step applies to one skill, from returned work only:
 * the level the skill shows now (its word's level, as the comment bank's
 * Generate reads it), so the step is the comment bank's sentence for that
 * level. { level: 1–3, key: 'Emerging' | 'Developing' | 'Proficient', top:
 * false }, or at Extending { level: 4, key: 'Extending', top: true }: there is no
 * step above it. null with nothing returned on the skill.
 * @param {string} cid
 * @param {string} sid
 * @param {string} sectionId
 */
export function nextStepLevel(cid, sid, sectionId) {
  var v = withReturnedOnly(function () {
    return readAsOfTerm(cid, null, function () {
      return getSectionProficiency(cid, sid, sectionId);
    });
  });
  if (!(v > 0)) return null;
  var level = _wordLevel(v);
  return { level: level, key: PROF_LABELS[/** @type {0 | 1 | 2 | 3 | 4} */ (level)], top: level === 4 };
}

/* How a class sits on one competency: each student's proficiency on a
   section (`which.sectionId`) or a group of sections (`which.groupId`),
   banded by its rounded level the way the cards colour it. Returns
   { bands: [{ level, label, ids }] Emerging first, values: { sid: level },
   avg: the mean level (0 when nobody is scored) }. Students not yet scored
   on it are left out. */
/**
 * @param {string} cid
 * @param {string[]} studentIds
 * @param {any} which
 */
export function competencyDistribution(cid, studentIds, which) {
  var bands = [1, 2, 3, 4].map(function (level) {
    return {
      level: level,
      label: PROF_LABELS[/** @type {0 | 1 | 2 | 3 | 4} */ (level)],
      ids: /** @type {string[]} */ ([]),
    };
  });
  /** @type {Record<string, number>} */
  var values = {};
  var total = 0;
  var count = 0;
  (studentIds || []).forEach(function (sid) {
    var v =
      which && which.groupId
        ? getGroupProficiency(cid, sid, which.groupId)
        : getSectionProficiency(cid, sid, which && which.sectionId);
    if (!(v > 0)) return;
    var level = Math.max(1, Math.min(4, roundLevel(v)));
    bands[level - 1].ids.push(sid);
    values[sid] = v;
    total += v;
    count++;
  });
  return { bands: bands, values: values, avg: count ? total / count : 0 };
}

/* ── A competency month by month (the dashboard's Change view) ──────────
   GRADE MATH (docs/plans/dashboard-cards-plan.md, B.2; for Colin's review).
   competencyMonthlyAverages(cid, studentIds, which, todayStr) averages the
   raw evidence, not the competency level: for each calendar month up to
   today's (todayStr, 'YYYY-MM-DD', defaults to today), each student's mean
   of their counted scores that month (getCountedTagScores: Excused work and
   work that doesn't count toward grades left out, a + or − worth a third of
   a level, points work as its level; scores of 0 left out) on the column's
   competencies (`which.sectionId`, or every section in `which.groupId`),
   then the mean of those students' means, each student counting once. A
   score's month is its own date, else its assessment's; undated scores and
   scores dated after today are left out. Months in which nobody has a
   score are skipped, so the class's first month is its first counted score.
   It is never a grade: the calculation method (average, most recent, decay)
   does not apply, only the month's mean.
   → [{ month: 'YYYY-MM', avg: level 1–4, students: n }] oldest first */
/**
 * @param {string} cid
 * @param {string[]} studentIds
 * @param {any} which
 * @param {string} todayStr
 */
export function competencyMonthlyAverages(cid, studentIds, which, todayStr) {
  var today = String(todayStr || (typeof getTodayStr === 'function' ? getTodayStr() : '')).slice(0, 10);
  var thisMonth = today.slice(0, 7);
  var sections = [];
  if (which && which.groupId) {
    var gi = getGroupedSections(cid).groups.find(function (/** @type {CalcSection} */ g) {
      return g.group.id === which.groupId;
    });
    sections = gi ? gi.sections : [];
  } else if (which && which.sectionId) {
    var sec = _getSectionById(cid, which.sectionId);
    if (sec) sections = [sec];
  }
  /** @type {any[]} */
  var tagIds = [];
  sections.forEach(function (/** @type {CalcSection} */ s) {
    (s.tags || []).forEach(function (/** @type {CalcEntry} */ t) {
      if (tagIds.indexOf(t.id) < 0) tagIds.push(t.id);
    });
  });
  var assessMap = _getAssessMap(cid);
  /** @type {Record<string, any>} */
  var byMonth = {}; // month -> [student means]
  (studentIds || []).forEach(function (sid) {
    /** @type {Record<string, { total: number; n: number; }>} */
    var sums = {}; // month -> { total, n }
    tagIds.forEach(function (tid) {
      getCountedTagScores(cid, sid, tid).forEach(function (sc) {
        var v = Number(sc.score);
        if (!(v > 0)) return;
        var d = String(sc.date || _assessmentDate(assessMap.get(sc.assessmentId)) || '').slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || (today && d > today)) return;
        var m = d.slice(0, 7);
        if (thisMonth && m > thisMonth) return;
        var s = sums[m] || (sums[m] = { total: 0, n: 0 });
        s.total += v;
        s.n++;
      });
    });
    Object.keys(sums).forEach(function (m) {
      (byMonth[m] = byMonth[m] || []).push(sums[m].total / sums[m].n);
    });
  });
  return Object.keys(byMonth)
    .sort()
    .map(function (m) {
      var list = byMonth[m];
      return {
        month: m,
        avg:
          list.reduce(function (/** @type {number} */ a, /** @type {number} */ b) {
            return a + b;
          }, 0) / list.length,
        students: list.length,
      };
    });
}

/* How far a competency's class average moved from one level to another, as
   the Change view prints it: points of a percent in a Letter or Both class
   ("↑ 12", each level's percent rounded first, as formatLevel prints it),
   levels to one decimal in a Proficiency class ("↓ 0.4"); "→ 0" when it
   rounds to nothing. { text, dir: 1 | 0 | -1 }; null when either side has
   no level. */
/**
 * @param {string} cid
 * @param {any} first
 * @param {any} last
 */
export function levelMoveText(cid, first, last) {
  if (!(first > 0 && last > 0)) return null;
  var d, amount;
  if (courseGradeMode(cid) === 'proficiency') {
    d = Math.round(_onPaper(last * 10)) - Math.round(_onPaper(first * 10));
    amount = (Math.abs(d) / 10).toFixed(1);
  } else {
    d = _wholePercent(levelToPercent(cid, last)) - _wholePercent(levelToPercent(cid, first));
    amount = String(Math.abs(d));
  }
  var dir = d > 0 ? 1 : d < 0 ? -1 : 0;
  return { text: (dir > 0 ? '↑ ' : dir < 0 ? '↓ ' : '→ ') + amount, dir: dir };
}

/* A classColumnAverage result as the class reads it: a level through
   formatLevel, points work as "7.4/10 \u00B7 74%", Complete/Incomplete work as
   its %. "\u2014" when nobody counts. */
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 * @param {CalcEntry} res
 */
export function classColumnAverageText(cid, assessment, res) {
  if (!res) return '\u2014';
  if (res.pct != null) {
    if (isCompletionScored(assessment) || res.mixed) return _wholePercent(res.pct) + '%';
    return (
      formatPoints(_oneDecimal(res.avg)) +
      '/' +
      formatPoints(pieceTotal(assessment) || 100) +
      ' \u00B7 ' +
      _wholePercent(res.pct) +
      '%'
    );
  }
  return formatColumnAverageLevel(cid, res.avg);
}

/* A Class Average that is a level (classColumnAverage's avg), as `as` asks
   (formatLevelAs's 'percent' or 'proficiency'), or as the class shows it
   (formatLevel) when `as` is left out. Call it only when someone counted.
   In a Letter class Missing counts as 0 in every column, so a column whose
   counted students are all Missing averages 0 and reads "0%", not the "—"
   of a column nobody counts in (Nov 3 bug sweep). It says 0% where the
   column prints proficiency figures too (the CSV, the printed sheet), as
   the screen does: a Letter class has no 0.0 level (Colin, 2026-11-03). */
/**
 * @param {string} cid
 * @param {any} avg
 * @param {string} [as]
 */
export function formatColumnAverageLevel(cid, avg, as) {
  if (!(avg > 0) && courseGradeMode(cid) === 'letter') return '0%';
  return as ? formatLevelAs(cid, avg, as) : formatLevel(cid, avg);
}

/* How many students sit at each grade, best first: by letter grade (A to F)
   in a Letter class, else by proficiency level (Extending to Emerging).
   A Both class counts by level, the grade it shows first. Each band has the
   `level` its colour comes from and the `ids` of its students; students
   with nothing to show yet aren't counted. */
/* The letter band above a course % (as shown): { letter, min }, the next
   letter up and the % it starts at (82.9 → A at 86). Null at A or with no
   %. Under 50 the next letter is C-. */
/**
 * @param {number | null | undefined} R
 */
export function nextLetterBand(R) {
  if (R == null || isNaN(Number(R))) return null;
  for (var i = BC_LETTER_BANDS.length - 1; i >= 0; i--) {
    if (BC_LETTER_BANDS[i].min > Number(R)) return { letter: BC_LETTER_BANDS[i].label, min: BC_LETTER_BANDS[i].min };
  }
  return null;
}

/**
 * @param {string} cid
 * @param {string[]} studentIds
 */
export function classGradeDistribution(cid, studentIds) {
  /** @type {Record<string, any>} */
  var bands;
  if (courseGradeMode(cid) === 'letter') {
    var under50 = percentageToLetter(0, cid);
    bands = BC_LETTER_BANDS.map(function (b) {
      return { label: b.min === 0 ? under50 : b.label, level: _percentLevel(b.min), ids: [] };
    });
    (studentIds || []).forEach(function (sid) {
      var lg = getCourseLetterData(cid, sid);
      if (!lg || lg.R == null) return;
      var letter = percentageToLetter(lg.R, cid);
      bands.forEach(function (/** @type {{ label: string, ids: string[] }} */ b) {
        if (b.label === letter) b.ids.push(sid);
      });
    });
  } else {
    bands = [4, 3, 2, 1].map(function (level) {
      return { label: PROF_LABELS[/** @type {0 | 1 | 2 | 3 | 4} */ (level)], level: level, ids: [] };
    });
    (studentIds || []).forEach(function (sid) {
      var level = roundLevel(getOverallProficiency(cid, sid));
      if (level >= 1 && level <= 4) bands[4 - level].ids.push(sid);
    });
  }
  return bands;
}

/**
 * @param {{ prof: number, date: string }[]} points
 */
export function renderGrowthSparkline(points) {
  if (!points || points.length === 0) return '<span style="font-size:0.75rem;color:var(--text-3)">No data yet</span>';
  return `<div class="growth-sparkline">${points
    .map((/** @type {{ prof: number, date: string }} */ p, /** @type {number} */ i) => {
      const color = PROF_COLORS[/** @type {0 | 1 | 2 | 3 | 4} */ (roundLevel(p.prof))] || PROF_COLORS[0];
      return `${i > 0 ? '<span class="sparkline-line"></span>' : ''}<span class="sparkline-dot" style="background:${color}" title="${formatDate(p.date)}: ${PROF_LABELS[/** @type {0 | 1 | 2 | 3 | 4} */ (roundLevel(p.prof))] || '—'}"></span>`;
    })
    .join('')}</div>`;
}

/* A calculation method's result on plain example scores (oldest first), as
   the Grading tab shows beside each method. The same _calcGroup the class
   uses, so the example can't drift from the real rule. recentLimit counts
   only the last N, as the class does. */
/**
 * @param {any} levels
 * @param {string} method
 * @param {number} decayWeight
 * @param {any} recentLimit
 */
export function calcMethodExample(levels, method, decayWeight, recentLimit) {
  var scores = (levels || []).map(function (/** @type {number} */ v, /** @type {number} */ i) {
    return { score: v, date: '2000-01-' + String(i + 1).padStart(2, '0') };
  });
  if (recentLimit >= 1 && method !== 'mostRecent') scores = _lastScoredEntries(scores, recentLimit);
  return _calcGroup(scores, method, decayWeight, null);
}

/* A course % as this class shows it: a whole number or one decimal. */
/**
 * @param {string} cid
 * @param {number | null | undefined} R
 */
export function formatCoursePercent(cid, R) {
  if (R == null || isNaN(R)) return '—';
  return _roundPercent(R, getRoundWholePercent(cid) ? 0 : 1) + '%';
}

/* What switching this class to another calculation method would do: how
   many students' overall proficiency changes, out of how many, and one
   example. Runs the class's own math under the new method and puts the
   saved method back. recentLimit, when given, previews "Count Only the Most
   Recent N" too (null: all scores). */
/**
 * @param {string} cid
 * @param {string} method
 * @param {number} [decayWeight]
 * @param {any} [recentLimit]
 */
export function previewCalcMethodChange(cid, method, decayWeight, recentLimit) {
  var cc = getCourseConfig(cid);
  var keep = { calcMethod: cc.calcMethod, decayWeight: cc.decayWeight, recentScoreLimit: cc.recentScoreLimit };
  var students = getStudents(cid);
  var shown = function (/** @type {number} */ v) {
    return v > 0 ? _figureText(v) : '';
  };
  var before = students.map(function (/** @type {CalcStudent} */ s) {
    return shown(getOverallProficiency(cid, s.id));
  });
  cc.calcMethod = method;
  if (decayWeight != null) cc.decayWeight = decayWeight;
  if (recentLimit !== undefined) {
    if (recentLimit) cc.recentScoreLimit = recentLimit;
    else delete cc.recentScoreLimit;
  }
  clearProfCache();
  var after = students.map(function (/** @type {CalcStudent} */ s) {
    return shown(getOverallProficiency(cid, s.id));
  });
  if (keep.calcMethod === undefined) delete cc.calcMethod;
  else cc.calcMethod = keep.calcMethod;
  if (keep.decayWeight === undefined) delete cc.decayWeight;
  else cc.decayWeight = keep.decayWeight;
  if (keep.recentScoreLimit === undefined) delete cc.recentScoreLimit;
  else cc.recentScoreLimit = keep.recentScoreLimit;
  clearProfCache();
  var changed = 0;
  /** @type {ChangeExample | null} */
  var example = null;
  students.forEach(function (/** @type {CalcStudent} */ s, /** @type {number} */ i) {
    if (before[i] === after[i]) return;
    changed++;
    if (!example && before[i] && after[i])
      example = {
        name: fullName(s),
        before: before[i],
        after: after[i],
      };
  });
  return { changed: changed, total: students.length, example: example };
}

/* What removing these competencies (section ids) would do to the class:
   how many students' overall grade changes, as the class shows it, out of
   how many, and one example. Works out the grades on a copy of the learning
   map held in memory for the moment, then puts the saved one back; nothing
   is saved. */
/**
 * @param {string} cid
 * @param {string[]} sectionIds
 */
export function previewCompetencyRemoval(cid, sectionIds) {
  /** @type {Record<string, boolean>} */
  var drop = {};
  (sectionIds || []).forEach(function (id) {
    drop[id] = true;
  });
  var students = getStudents(cid);
  var text = function (/** @type {string} */ sid) {
    return studentGradeSummary(cid, sid).text || '';
  };
  var before = students.map(function (/** @type {CalcStudent} */ s) {
    return text(s.id);
  });
  var saved = /** @type {Record<string, any>} */ (_cache.learningMaps)[cid];
  var map = getLearningMap(cid);
  /** @type {Record<string, any>} */
  var after;
  try {
    /** @type {Record<string, any>} */ (_cache.learningMaps)[cid] = Object.assign({}, map, {
      sections: (map.sections || []).filter(function (/** @type {CalcSection} */ sec) {
        return !drop[sec.id];
      }),
    });
    clearProfCache();
    after = students.map(function (/** @type {CalcStudent} */ s) {
      return text(s.id);
    });
  } finally {
    if (saved === undefined) delete (/** @type {Record<string, any>} */ (_cache.learningMaps)[cid]);
    else /** @type {Record<string, any>} */ (_cache.learningMaps)[cid] = saved;
    clearProfCache();
  }
  var changed = 0;
  /** @type {ChangeExample | null} */
  var example = null;
  students.forEach(function (/** @type {CalcStudent} */ s, /** @type {number} */ i) {
    if (before[i] === after[i]) return;
    changed++;
    if (!example && before[i] && after[i]) example = { name: fullName(s), before: before[i], after: after[i] };
  });
  return { changed: changed, total: students.length, example: example };
}

/* What turning Folders Count as One on or off would do, for its confirm:
   how many students' overall proficiency changes, out of how many, and one
   example. `change` is { on } for the class, or { groupId, on } for one
   folder's Counts as One. Runs the class's own math with the change and
   puts the saved value back. */
/**
 * @param {string} cid
 * @param {CalcEntry} change
 */
export function previewFolderCountChange(cid, change) {
  change = change || {};
  var cc = getCourseConfig(cid);
  var group = change.groupId ? getCompetencyGroupById(cid, change.groupId) : null;
  var target = group || cc;
  var field = group ? 'countsAsOne' : 'foldersCountAsOne';
  return _previewOverallChange(cid, target, field, !!change.on);
}

/* What a change to the class's competencies would do to the overall
   proficiency, for its confirm, counted as previewFolderCountChange counts:
   `change(copy)` makes the change on a copy of the learning map, the class's
   own math runs on the copy, and the saved map is put back. */
/**
 * @param {string} cid
 * @param {any} change
 */
export function previewLearningMapChange(cid, change) {
  var students = getStudents(cid);
  var shown = function (/** @type {number} */ v) {
    return v > 0 ? _figureText(v) : '';
  };
  var before = students.map(function (/** @type {CalcStudent} */ s) {
    return shown(getOverallProficiency(cid, s.id));
  });
  var saved = /** @type {Record<string, any>} */ (_cache.learningMaps)[cid];
  var copy = structuredClone(getLearningMap(cid));
  /** @type {Record<string, any>} */
  var after;
  try {
    change(copy);
    /** @type {Record<string, any>} */ (_cache.learningMaps)[cid] = copy;
    if (typeof clearProfCache === 'function') clearProfCache();
    after = students.map(function (/** @type {CalcStudent} */ s) {
      return shown(getOverallProficiency(cid, s.id));
    });
  } finally {
    /** @type {Record<string, any>} */ (_cache.learningMaps)[cid] = saved;
    if (typeof clearProfCache === 'function') clearProfCache();
  }
  var changed = 0;
  /** @type {ChangeExample | null} */
  var example = null;
  students.forEach(function (/** @type {CalcStudent} */ s, /** @type {number} */ i) {
    if (before[i] === after[i]) return;
    changed++;
    if (!example && before[i] && after[i]) example = { name: fullName(s), before: before[i], after: after[i] };
  });
  return { changed: changed, total: students.length, example: example };
}

/* What turning Each Course Counts Equally on or off would do, for its
   confirm, counted as previewFolderCountChange counts. */
/**
 * @param {string} cid
 * @param {boolean} on
 */
export function previewCoursesEqualChange(cid, on) {
  return _previewOverallChange(cid, getCourseConfig(cid), 'coursesCountEqually', !!on);
}

/* Runs the class's own math with target[field] = value and puts the saved
   value back: how many students' overall proficiency changes, out of how
   many, and one example. */
/**
 * @param {string} cid
 * @param {any} target
 * @param {string} field
 * @param {any} value
 */
export function _previewOverallChange(cid, target, field, value) {
  var students = getStudents(cid);
  var shown = function (/** @type {number} */ v) {
    return v > 0 ? _figureText(v) : '';
  };
  var before = students.map(function (/** @type {CalcStudent} */ s) {
    return shown(getOverallProficiency(cid, s.id));
  });
  var had = Object.prototype.hasOwnProperty.call(target, field);
  var kept = target[field];
  /** @type {Record<string, any>} */
  var after;
  try {
    target[field] = value;
    after = students.map(function (/** @type {CalcStudent} */ s) {
      return shown(getOverallProficiency(cid, s.id));
    });
  } finally {
    if (had) target[field] = kept;
    else delete target[field];
  }
  var changed = 0;
  /** @type {ChangeExample | null} */
  var example = null;
  students.forEach(function (/** @type {CalcStudent} */ s, /** @type {number} */ i) {
    if (before[i] === after[i]) return;
    changed++;
    if (!example && before[i] && after[i]) example = { name: fullName(s), before: before[i], after: after[i] };
  });
  return { changed: changed, total: students.length, example: example };
}

/* ── Class Results ─────────────────────────────────────────────
   The numbers behind the Class Average's hover card and the Class Results
   panel (docs/plans/class-results-plan.md; Colin, 2026-11-05). Each takes
   the gradebook's whole roster, and counts a student exactly as the Class
   Average does (columnCountedValue, COLUMN_STATUS_RULES): in a Letter class
   Missing is 0, in a Proficiency or Both class it is left out, Excused is
   always left out. None of them compares a group of students (a designation,
   ELL) with the class: a designation is only ever a tag beside a name. */

/* The middle of a list of numbers (the mean of the two middle ones for an
   even count); null for an empty list. The Assignments page's Median uses
   it too, so the two can't disagree. */
/**
 * @param {number[]} list
 */
export function medianOf(list) {
  var sorted = (list || [])
    .filter(function (/** @type {number | string | null | undefined} */ v) {
      return v != null && isFinite(Number(v));
    })
    .map(Number)
    .sort(function (/** @type {number} */ x, /** @type {number} */ y) {
      return x - y;
    });
  if (!sorted.length) return null;
  var mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/* What each counted student has in one column, lowest first, with the
   median, lowest and highest. A level column gives { value } per student (a
   level, 0 for a Letter class's Missing); points work read as points gives
   { value: earned, possible, pct }. Null when nobody counts. */
/**
 * @param {string} cid
 * @param {CalcStudent[]} students
 * @param {CalcEntry} col
 */
export function classColumnSpread(cid, students, col) {
  const pctOf = (/** @type {any} */ v) => v.pct;
  var a = col && col.assessment;
  if (!a) return null;
  var asPoints = isPointsScored(a) && col.measure !== 'level';
  /** @type {any[]} */
  var values = [];
  let mixed = false;
  (students || []).forEach(function (s) {
    var v = /** @type {{ earned: number, possible: number, value: number } | null} */ (
      columnCountedValue(cid, s.id, col)
    );
    if (!v) return;
    if (asPoints && _onPaper(/** @type {any} */ (v).possible) !== _onPaper(pieceTotal(a) || 100)) mixed = true;
    if (asPoints)
      values.push({
        sid: s.id,
        value: v.earned,
        possible: v.possible,
        pct: v.possible > 0 ? (v.earned / v.possible) * 100 : 0,
      });
    else values.push({ sid: s.id, value: v.value });
  });
  if (!values.length) return null;
  values.sort(function (x, y) {
    return x.value - y.value;
  });
  const res = /** @type {any} */ ({
    values: values,
    median: medianOf(
      values.map(function (v) {
        return v.value;
      }),
    ),
    low: values[0].value,
    high: values[values.length - 1].value,
    count: values.length,
    points: asPoints,
  });
  // Some student's total is not the piece's: points then read as each one's % (classSpreadFigureText).
  if (mixed) {
    res.mixed = true;
    res.lowPct = Math.min.apply(null, values.map(pctOf));
    res.highPct = Math.max.apply(null, values.map(pctOf));
    res.medianPct = medianOf(values.map(pctOf));
  }
  return res;
}

// A counted value's band, 1–4: a level rounded, or points through the
// class's Points to Proficiency table. A Letter class's Missing (0) is 1.
/**
 * @param {string} cid
 * @param {CalcEntry} v
 * @param {boolean} asPoints
 */
export function _spreadBand(cid, v, asPoints) {
  var level = asPoints ? pointsToProf(v.value, v.possible, _scaleOf(cid)) : roundLevel(v.value);
  return Math.max(1, Math.min(4, level || 1));
}

/* How many counted students sit at each level on one column, from the
   rounded level of what they count for (classColumnSpread). { counts: {1..4},
   ids: {1..4: [sid]}, scored }. */
/**
 * @param {string} cid
 * @param {CalcStudent[]} students
 * @param {CalcEntry} col
 */
export function classColumnLevelCounts(cid, students, col) {
  /** @type {Record<number, number>} */
  var counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  /** @type {Record<number, string[]>} */
  var ids = { 1: [], 2: [], 3: [], 4: [] };
  var spread = classColumnSpread(cid, students, col);
  if (spread)
    spread.values.forEach(function (/** @type {{ sid: string, value: number, possible: number }} */ v) {
      // Runs only when spread is set (the if above).
      var band = _spreadBand(cid, v, /** @type {{ points: boolean }} */ (spread).points);
      counts[band]++;
      ids[band].push(v.sid);
    });
  return { counts: counts, ids: ids, scored: spread ? spread.count : 0 };
}

/* The four levels in the order the class draws them (levelOrderFor), each
   with its name for a legend or a bar ("Proficient"), whatever the
   grading style: [{ level, label }]. */
/**
 * @param {string} cid
 */
export function levelBands(cid) {
  return levelOrderFor(cid).map(function (level) {
    return { level: level, label: PROF_LABELS[/** @type {0 | 1 | 2 | 3 | 4} */ (level)] };
  });
}

// One row of a results grid from each student's level on it (null: not
// scored), banded by the rounded level.
/**
 * @param {CalcStudent[]} students
 * @param {(sid: string) => number | null} levelOf
 * @returns {GridRow}
 */
export function _gridRow(students, levelOf) {
  /** @type {Record<number, number>} */
  var counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  /** @type {Record<number, string[]>} */
  var ids = { 1: [], 2: [], 3: [], 4: [] };
  var total = 0;
  var n = 0;
  (students || []).forEach(function (s) {
    var v = levelOf(s.id);
    if (v == null || !(v > 0)) return;
    var band = Math.max(1, Math.min(4, roundLevel(v)));
    counts[band]++;
    ids[band].push(s.id);
    total += v;
    n++;
  });
  return { counts: counts, ids: ids, avg: n ? total / n : null, count: n };
}

/* A rubric assessment's results by criterion: one row per criterion in the
   rubric's order, each student's level on it from rubricCriterionLevel
   (Missing and Excused leave a student out). Null with no rubric. */
/**
 * @param {string} cid
 * @param {CalcStudent[]} students
 * @param {CalcAssessment} assessment
 */
export function classRubricGrid(cid, students, assessment) {
  var rubric = _assessmentRubric(cid, assessment);
  if (!rubric || !(rubric.criteria || []).length) return null;
  var criteria = rubric.criteria.slice().sort(function (/** @type {CalcRubric} */ x, /** @type {CalcRubric} */ y) {
    return (Number(x.displayOrder) || 0) - (Number(y.displayOrder) || 0);
  });
  return {
    rows: criteria
      .filter(function (/** @type {CalcRubric} */ c) {
        return c && c.id;
      })
      .map(function (/** @type {CalcRubric} */ c) {
        var row = _gridRow(students, function (/** @type {string} */ sid) {
          return rubricCriterionLevel(cid, sid, assessment, c);
        });
        row.id = c.id;
        row.kind = 'criterion';
        row.name = c.name || c.label || '';
        return row;
      }),
  };
}

/* An assessment's results by competency: one row per row of its
   Competencies view (rubricCompetencyRowKeys). On rubric work a student's
   mark is competencyLevelFromCriteria's (several criteria that disagree give
   the lowest); a criterion that feeds no competency is its own row. On other
   work it is the student's score on that competency. Missing and Excused
   leave a student out. Null when the work scores no competency. */
/**
 * @param {string} cid
 * @param {CalcStudent[]} students
 * @param {CalcAssessment} assessment
 */
export function classCompetencyGrid(cid, students, assessment) {
  if (!assessment || isPointsScored(assessment) || isDibelsScored(assessment)) return null;
  var keys = rubricCompetencyRowKeys(cid, assessment).filter(function (/** @type {string} */ k) {
    return !isUnlinkedTag(k);
  });
  if (!keys.length) return null;
  var rubric = _assessmentRubric(cid, assessment);
  /** @type {Record<string, any>} */
  var critById = {};
  ((rubric && rubric.criteria) || []).forEach(function (/** @type {CalcRubric} */ c) {
    if (c && c.id) critById[c.id] = c;
  });
  /**
   * @param {string} sid
   */
  function out(sid) {
    var st = _scoreRead.status(cid, sid, assessment.id);
    return st === 'NS' || st === 'EXC';
  }
  return {
    rows: keys.map(function (/** @type {string} */ key) {
      var crit = critById[key];
      var row = _gridRow(students, function (/** @type {string} */ sid) {
        if (out(sid)) return null;
        if (crit) return rubricCriterionLevel(cid, sid, assessment, crit);
        if (rubric) {
          var m = competencyLevelFromCriteria(cid, sid, assessment, key);
          return m ? scoreModValue({ score: m.score, mod: m.mod }) : null;
        }
        var entry = (_scoreRead.scores(cid)[sid] || []).find(function (/** @type {CalcEntry} */ e) {
          return e.assessmentId === assessment.id && e.tagId === key;
        });
        return entry && entry.score > 0 ? scoreModValue(entry) : null;
      });
      row.id = key;
      row.kind = crit ? 'criterion' : 'competency';
      row.name = crit ? crit.name || crit.label || '' : '';
      return row;
    }),
  };
}

/* Who has what on one assessment: Missing, Excused and Late (Late keeps its
   score), the students with nothing yet (unmarked), and how many are
   scored (Late included). Each list holds student ids in roster order. */
/**
 * @param {string} cid
 * @param {CalcStudent[]} students
 * @param {CalcAssessment} assessment
 */
export function classColumnStatusCounts(cid, students, assessment) {
  /** @type {{ scored: number, total: number, missing: string[], excused: string[], late: string[], unmarked: string[] }} */
  var res = { scored: 0, total: (students || []).length, missing: [], excused: [], late: [], unmarked: [] };
  (students || []).forEach(function (s) {
    var status = _scoreRead.status(cid, s.id, assessment.id);
    if (status === 'NS') return res.missing.push(s.id);
    if (status === 'EXC') return res.excused.push(s.id);
    if (status === 'LATE') res.late.push(s.id);
    var cell = assessmentCellValue(cid, s.id, assessment);
    if (cell.kind === 'none' || (cell.kind === 'dibels' && !cell.dibels)) res.unmarked.push(s.id);
    else res.scored++;
  });
  return res;
}

/* Of the students scored on an assessment, who has written feedback on it:
   an overall comment, or a comment on any rubric criterion. Observations
   are not feedback here. { withComment: [sid], without: [sid] }. */
/**
 * @param {string} cid
 * @param {CalcStudent[]} students
 * @param {CalcAssessment} assessment
 */
export function classFeedbackCounts(cid, students, assessment) {
  /** @type {{ withComment: string[], without: string[] }} */
  var res = { withComment: [], without: [] };
  (students || []).forEach(function (s) {
    var status = _scoreRead.status(cid, s.id, assessment.id);
    if (status === 'NS' || status === 'EXC') return;
    var cell = assessmentCellValue(cid, s.id, assessment);
    if (cell.kind === 'none' || (cell.kind === 'dibels' && !cell.dibels)) return;
    var has =
      !!String(_scoreRead.comment(cid, s.id, assessment.id) || '').trim() ||
      (_scoreRead.scores(cid)[s.id] || []).some(function (/** @type {CalcEntry} */ e) {
        return e && e.assessmentId === assessment.id && String(e.critNote || '').trim();
      });
    (has ? res.withComment : res.without).push(s.id);
  });
  return res;
}

// What kind of score a piece takes, for comparing like with like.
/**
 * @param {CalcAssessment} a
 */
export function _scoreKind(a) {
  if (isDibelsScored(a)) return 'dibels';
  if (isCompletionScored(a)) return 'complete';
  if (isPointsScored(a)) return 'points';
  return 'level';
}

/* The `n` pieces before this one in its category (or with no category,
   when it has none) that are scored the same way (points, levels or
   Complete/Incomplete) and have a Class Average, newest first:
   [{ assessment, average (classColumnAverage), text }]. Null when there are
   none, and for DIBELS. */
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 * @param {number} [n]
 */
export function earlierInCategory(cid, assessment, n) {
  if (!assessment || isDibelsScored(assessment)) return null;
  var limit = n == null ? 3 : n;
  var date = _assessmentDate(assessment);
  if (!date) return null;
  var cat = assessment.categoryId || assessment.category_id || null;
  var kind = _scoreKind(assessment);
  var students = typeof getStudents === 'function' ? getStudents(cid) : [];
  var out = (getAssessments(cid) || [])
    .filter(function (/** @type {CalcAssessment} */ x) {
      var d = _assessmentDate(x);
      return (
        x.id !== assessment.id &&
        (x.categoryId || x.category_id || null) === cat &&
        _scoreKind(x) === kind &&
        d &&
        d < date
      );
    })
    .sort(function (/** @type {CalcAssessment} */ x, /** @type {CalcAssessment} */ y) {
      // Newest first; same-date pieces by the order they count in, later first.
      return _assessmentDate(y).localeCompare(_assessmentDate(x)) || samePieceDateOrder(cid, y.id, x.id);
    })
    .map(function (/** @type {CalcAssessment} */ x) {
      var avg = classColumnAverage(cid, students, { assessment: x });
      return avg ? { assessment: x, average: avg, text: classColumnAverageText(cid, x, avg) } : null;
    })
    .filter(Boolean)
    .slice(0, limit);
  return out.length ? out : null;
}

/* A points piece's scores in bands of `bandSize` points (default a tenth of its most, pieceTotal, at least 1), for the
   Score Spread chart, lowest first. Each band is { lo, hi, ids, byLevel: {1..4: [sid]} }, the level from the class's
   Points to Proficiency table; the last band runs to the most (and holds extra credit). levelRanges names the points
   each level takes, from that table: { 1: 'under 25', 2: '25–32', … }. Null with no maximum. */
/**
 * @param {string} cid
 * @param {CalcStudent[]} students
 * @param {CalcAssessment} assessment
 * @param {any} [bandSize]
 */
export function pointsBands(cid, students, assessment, bandSize) {
  var max = pieceTotal(assessment);
  if (!(max > 0) || isCompletionScored(assessment)) return null;
  var size = bandSize > 0 ? bandSize : Math.max(1, Math.round(max / 10));
  var count = Math.max(1, Math.floor(max / size));
  var scale = _scaleOf(cid);
  /** @type {any[]} */
  var bands = [];
  for (var i = 0; i < count; i++) {
    bands.push({
      lo: i * size,
      hi: i === count - 1 ? max : i * size + size - 1,
      ids: [],
      byLevel: { 1: [], 2: [], 3: [], 4: [] },
    });
  }
  var spread = classColumnSpread(cid, students, { assessment: assessment });
  ((spread && spread.values) || []).forEach(
    function (/** @type {{ sid: string, value: number, possible: number }} */ v) {
      // Banded at the points the student's % comes to on the piece's total (their own total is not the piece's).
      const onPiece = v.possible > 0 ? (v.value / v.possible) * max : v.value;
      const at = Math.min(count - 1, Math.max(0, Math.floor(onPiece / size)));
      bands[at].ids.push(v.sid);
      bands[at].byLevel[_spreadBand(cid, v, true)].push(v.sid);
    },
  );
  /** @type {Record<string, number>} */
  var starts = {};
  ((scale && scale.boundaries) || DEFAULT_GRADING_SCALE.boundaries).forEach(function (/** @type {CalcEntry} */ b) {
    var p = Math.ceil((Number(b.min) / 100) * max - 1e-9);
    if (starts[b.proficiency] == null || p < starts[b.proficiency]) starts[b.proficiency] = p;
  });
  /** @type {Record<string, string>} */
  var levelRanges = {};
  [1, 2, 3, 4].forEach(function (level) {
    if (starts[level] == null) return;
    /** @type {number | null} */
    var next = null;
    [1, 2, 3, 4].forEach(function (l) {
      if (starts[l] != null && starts[l] > starts[level] && (next == null || starts[l] < next)) next = starts[l];
    });
    var hi = next == null ? max : next - 1;
    levelRanges[level] =
      starts[level] <= 0 && next != null
        ? 'under ' + formatPoints(next)
        : formatPoints(starts[level]) + (hi > starts[level] ? '–' + formatPoints(hi) : '');
  });
  return { size: size, bands: bands, levelRanges: levelRanges, max: max };
}

/* A Complete/Incomplete piece: who is Complete, Incomplete, unmarked,
   Missing and Excused, and its Class Average % (Missing as 0, Excused left
   out, as getClassPointsAverage counts it; null when nobody counts). */
/**
 * @param {string} cid
 * @param {CalcStudent[]} students
 * @param {CalcAssessment} assessment
 */
export function completionCounts(cid, students, assessment) {
  /** @type {{ complete: string[], incomplete: string[], unmarked: string[], missing: string[], excused: string[], pct: number | null | undefined }} */
  var res = { complete: [], incomplete: [], unmarked: [], missing: [], excused: [], pct: null };
  (students || []).forEach(function (s) {
    var status = _scoreRead.status(cid, s.id, assessment.id);
    if (status === 'NS') return res.missing.push(s.id);
    if (status === 'EXC') return res.excused.push(s.id);
    var mark = _scoreRead.completionMark(cid, s.id, assessment);
    if (mark === 'complete') res.complete.push(s.id);
    else if (mark === 'incomplete') res.incomplete.push(s.id);
    else res.unmarked.push(s.id);
  });
  var avg = getClassPointsAverage(cid, students, assessment);
  res.pct = avg ? avg.pct : null;
  return res;
}

// DIBELS support levels, lowest first.
/** @type {Record<string, number>} */
export var DIBELS_RANK = { intensive: 1, strategic: 2, core: 3, above: 4 };

/* A DIBELS benchmark's reading levels (Oral Reading Fluency) for the class,
   per window: { periods: { boy|moy|eoy: { counts, ids, tested,
   medianWrc, medianAccuracy (null when no errors are entered) } },
   rows: { sid: { boy|moy|eoy: { wrc, accuracy, level } } }, latest (the
   last window anyone was tested in, or null), previous (the tested window
   before it), moved: { up, same, down: [{ sid, from, to }] } between those
   two }. Missing and Excused students are left out. */
/**
 * @param {string} cid
 * @param {CalcStudent[]} students
 * @param {CalcAssessment} assessment
 */
export function dibelsClassResults(cid, students, assessment) {
  /** @type {Record<string, any>} */
  var periods = {};
  /** @type {Record<string, any>} */
  var rows = {};
  DIBELS_PERIODS.forEach(function (p) {
    periods[p] = {
      counts: { intensive: 0, strategic: 0, core: 0, above: 0 },
      ids: { intensive: [], strategic: [], core: [], above: [] },
      tested: 0,
      medianWrc: null,
      medianAccuracy: null,
    };
  });
  /** @type {Record<string, any>} */
  var wrcs = {};
  /** @type {Record<string, any>} */
  var accs = {};
  (students || []).forEach(function (s) {
    var status = _scoreRead.status(cid, s.id, assessment.id);
    if (status === 'NS' || status === 'EXC') return;
    DIBELS_PERIODS.forEach(function (p) {
      var row = _scoreRead.dibels(cid, s.id, assessment.id, p);
      if (!row || row.orfWrc == null) return;
      var level = dibelsLevel('orf', p, row.orfWrc);
      if (!level) return;
      var acc = dibelsAccuracy(row.orfWrc, row.orfErrors);
      if (!rows[s.id]) rows[s.id] = {};
      rows[s.id][p] = { wrc: row.orfWrc, accuracy: acc, level: level };
      periods[p].counts[level]++;
      periods[p].ids[level].push(s.id);
      periods[p].tested++;
      (wrcs[p] = wrcs[p] || []).push(row.orfWrc);
      if (acc != null) (accs[p] = accs[p] || []).push(acc);
    });
  });
  var tested = DIBELS_PERIODS.filter(function (p) {
    periods[p].medianWrc = medianOf(wrcs[p] || []);
    periods[p].medianAccuracy = medianOf(accs[p] || []);
    return periods[p].tested > 0;
  });
  var latest = tested.length ? tested[tested.length - 1] : null;
  var previous = tested.length > 1 ? tested[tested.length - 2] : null;
  /** @type {Record<'up' | 'same' | 'down', { sid: string, from: any, to: any }[]>} */
  var moved = { up: [], same: [], down: [] };
  if (latest && previous)
    Object.keys(rows).forEach(function (sid) {
      // Only run when latest and previous are both set (the if above).
      var now = rows[sid][/** @type {string} */ (latest)];
      var before = rows[sid][/** @type {string} */ (previous)];
      if (!now || !before) return;
      var d = DIBELS_RANK[now.level] - DIBELS_RANK[before.level];
      moved[d > 0 ? 'up' : d < 0 ? 'down' : 'same'].push({ sid: sid, from: before.level, to: now.level });
    });
  return { periods: periods, rows: rows, latest: latest, previous: previous, moved: moved };
}

/* Roughly how much of the course % one assessment carries as the class is
   set up, for the line under the Class Results title ("12% of the course
   grade"): its category's weight over the weights of the categories that
   hold counted work, times its share of the category (its points, or its
   Factor in an Average of Percentages category, over the category's). A
   class with no categories shares by points alone. A whole percent, or
   null when the class shows no % or the work counts toward no grade. Each
   student's real share moves with what they have handed in. */
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 */
export function assessmentCourseShare(cid, assessment) {
  var worth = assessmentCourseWorth(cid, assessment);
  if (!worth || (worth.kind !== 'points' && worth.kind !== 'percent')) return null;
  var own = worth.kind === 'points' ? worth.points : worth.factor;
  var counted = _scopedAssessments(cid).filter(function (/** @type {CalcAssessment} */ x) {
    return !isDibelsScored(x) && countsTowardGrades(cid, x);
  });
  var catOf = function (/** @type {CalcAssessment} */ x) {
    return x.categoryId || x.category_id || null;
  };
  var categories = (getCategories(cid) || []).filter(function (/** @type {CalcEntry} */ c) {
    return (
      Number(c.weight || 0) > 0 &&
      counted.some(function (/** @type {CalcAssessment} */ x) {
        return catOf(x) === c.id;
      })
    );
  });
  var cat = catOf(assessment);
  var mates = counted.filter(function (/** @type {CalcAssessment} */ x) {
    return categories.length ? catOf(x) === cat : true;
  });
  var total = 0;
  mates.forEach(function (/** @type {CalcAssessment} */ x) {
    var w = assessmentCourseWorth(cid, x);
    // worth is not null here (checked above, never changed), and w has worth's kind, so it has that field.
    if (w && w.kind === /** @type {CourseWorth} */ (worth).kind)
      total +=
        /** @type {CourseWorth} */ (worth).kind === 'points'
          ? /** @type {{ points: number }} */ (w).points
          : /** @type {{ factor: number }} */ (w).factor;
  });
  if (!(total > 0) || !(own > 0)) return null;
  var catShare = 1;
  if (categories.length) {
    var weightSum = 0;
    var mine = 0;
    categories.forEach(function (/** @type {CalcEntry} */ c) {
      weightSum += Number(c.weight || 0);
      if (c.id === cat) mine = Number(c.weight || 0);
    });
    if (!(weightSum > 0) || !(mine > 0)) return null;
    catShare = mine / weightSum;
  }
  return Math.round(catShare * (own / total) * 100);
}

/* A figure from classColumnSpread as the class reads it: points as
   "38/50", a level through formatColumnAverageLevel ("86%", "3.0",
   "3.0 · 75%"). */
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 * @param {number | null | undefined} value
 * @param {boolean} [points]
 */
export function classSpreadText(cid, assessment, value, points) {
  if (value == null) return '—';
  if (points) return formatPoints(_oneDecimal(value)) + '/' + formatPoints(pieceTotal(assessment) || 100);
  return formatColumnAverageLevel(cid, value);
}

/* A Class Average short enough for a narrow row: points work as its pooled %, the rest as classColumnAverageText. */
/** @param {string} cid @param {any} assessment @param {any} res */
export function classColumnAverageShortText(cid, assessment, res) {
  if (res && isPointsScored(assessment) && !isCompletionScored(assessment)) return _wholePercent(res.pct) + '%';
  return classColumnAverageText(cid, assessment, res);
}

/* A points Class Average (classColumnAverage's result) as "6/10", or its pooled % ("76%") when some student's
   total is not the piece's. */
/** @param {any} assessment @param {any} stats */
export function classPointsAverageText(assessment, stats) {
  if (stats.mixed) return _wholePercent(stats.pct) + '%';
  return formatPoints(_oneDecimal(stats.avg)) + '/' + formatPoints(pieceTotal(assessment) || 100);
}

/* The median, lowest or highest (`which`) of a points spread as the class reads it: "38/50", or its % ("76%")
   when some student's total is not the piece's, since points out of different totals cannot be lined up. */
/** @param {string} cid @param {any} assessment @param {any} spread @param {'median' | 'low' | 'high'} which */
export function classSpreadFigureText(cid, assessment, spread, which) {
  if (!spread) return '—';
  if (spread.mixed) return _wholePercent(spread[which + 'Pct']) + '%';
  return classSpreadText(cid, assessment, spread[which], true);
}

/* A spread's lowest to highest as the class reads it: "63–100%" in a
   Letter class, "1.0–4.0" in a Proficiency or Both class, "18–50/50" for
   points. */
/**
 * @param {string} cid
 * @param {CalcAssessment} assessment
 * @param {CalcEntry} spread
 */
export function classSpreadRangeText(cid, assessment, spread) {
  if (!spread) return '—';
  if (spread.points && spread.mixed) return _wholePercent(spread.lowPct) + '–' + _wholePercent(spread.highPct) + '%';
  if (spread.points)
    return (
      formatPoints(_oneDecimal(spread.low)) +
      '–' +
      formatPoints(_oneDecimal(spread.high)) +
      '/' +
      formatPoints(pieceTotal(assessment) || 100)
    );
  if (courseGradeMode(cid) === 'letter')
    return (
      formatColumnAverageLevel(cid, spread.low).replace('%', '') + '–' + formatColumnAverageLevel(cid, spread.high)
    );
  return levelFigure(spread.low, '0.0') + '–' + levelFigure(spread.high);
}

/* ── Namespace ──────────────────────────────────────────────── */
export const Calc = {
  withReturnedOnly,
  samePieceDateOrder,
  inCountingOrder,
  medianOf,
  classColumnSpread,
  classColumnLevelCounts,
  levelBands,
  classRubricGrid,
  classCompetencyGrid,
  classColumnStatusCounts,
  classFeedbackCounts,
  earlierInCategory,
  pointsBands,
  completionCounts,
  dibelsClassResults,
  classSpreadText,
  classSpreadFigureText,
  classPointsAverageText,
  classColumnAverageShortText,
  studentPointsReading,
  classSpreadRangeText,
  assessmentCourseShare,
  calcMethodExample,
  getRecentScoreLimit,
  getFoldersCountAsOne,
  getCoursesCountEqually,
  courseSubjectIds,
  previewCoursesEqualChange,
  previewLearningMapChange,
  folderCountsAsOne,
  folderAverageNote,
  previewFolderCountChange,
  previewCompetencyRemoval,
  formatCoursePercent,
  previewCalcMethodChange,
  clearProfCache,
  bumpGradeData,
  setActiveTerm,
  getActiveTerm,
  assessmentInYearToDate,
  assessmentInTermWindow,
  previousReportTerm,
  readAsOfTerm,
  getClassPointsAverage,
  classColumnAverage,
  columnCountedValue,
  isScoreOutOfRange,
  courseShowsLetterGrades,
  pointsToProf,
  quizSuggestions,
  quizShortResult,
  quizByLevel,
  quizCompetencyEvidence,
  quizLevelOffered,
  quizLevelAverage,
  quizSpelled,
  quizBlanksRight,
  quizMatchRight,
  quizOrderRight,
  getCategoryWeights,
  getAssessmentWeight,
  getAssessmentOverallScore,
  getRubricAssessmentScore,
  getCategoryAverage,
  levelToPercent,
  countsAsStepPercents,
  percentageToLetter,
  courseHasEnded,
  getCourseLetterData,
  courseGradeMode,
  formatLevel,
  printedLevel,
  roundLevel,
  wholePercent,
  oneDecimal,
  assessmentCellValue,
  levelWord,
  studentLevelText,
  studentMarkText,
  studentLevelChange,
  studentGradeText,
  studentGroupGradeText,
  studentLevelBarPercent,
  studentLevelStep,
  studentGradeBadges,
  reportingBasis,
  viewedReportTerm,
  levelCode,
  scoreLevelCode,
  studentRosterBadges,
  studentGradeSummary,
  classGradeSummary,
  classGradeChange,
  monthAgoDate,
  skillMonthChange,
  gradeMonthChange,
  nextStepLevel,
  reportName,
  classGradeDistribution,
  competencyDistribution,
  classColumnAverageText,
  formatColumnAverageLevel,
  getAssessmentGroupPercentage,
  rubricCompetencyIds,
  rubricCriteriaForTag,
  rubricWholeTagIds,
  rubricScoredTagIds,
  wholeRubricLevel,
  competencyLevelFromCriteria,
  rubricCompetencyRowKeys,
  rubricRowScoreKeys,
  tagMarksByAssessment,
  assessmentCourseWorth,
  assessmentGroupGrade,
  classAssessmentGroupGrade,
  groupGradeGap,
  groupGradeDiff,
  groupGradeValue,
  startAndNow,
  studentGrowthLine,
  averageLevels,
  categoryCourseShares,
  rubricCriterionLevel,
  nearestScoreLevel,
  nearestScoreLevelName,
  calcProficiency,
  getTagScores,
  getTagProficiency,
  describeCalcMethod,
  getSectionProficiency,
  getSectionProficiencyRaw,
  getSectionOverride,
  sectionOverrideInView,
  setSectionOverride,
  getGroupProficiency,
  getOverallProficiency,
  calcLetterGrade,
  getSectionTrend,
  getSectionEvidenceCount,
  getFocusAreas,
  getCompletionPct,
  completionRing,
  getSectionGrowthData,
  renderGrowthSparkline,
};

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _scaleOf,
  withMissingLeftOut,
  _isLeftOut,
  _isScoreMap,
  _activeTerm,
  _termKey,
  _ck,
  _assessmentDate,
  _scopedAssessments,
  _everyAssessmentIds,
  _swapProfCaches,
  _getAW,
  _getAssessMap,
  _getSectionById,
  _pieceIndex,
  _pieceMeasures,
  _cmpText,
  _pieceMadeHereAt,
  _pieceMadeAt,
  _pieceOrderFacts,
  _pieceRank,
  _evidenceCompare,
  _orderedEntries,
  _overallStandsAlone,
  _holdsPoints,
  _pieceScoreEntry,
  pointsOwnTotal,
  _ownOutOf,
  pointsPossibleFor,
  pieceTotal,
  _quizSum,
  _quizWorth,
  QUIZ_LEVEL_RULES,
  quizByLevel,
  quizLevelOffered,
  quizLevelAverage,
  _quizMarkLevel,
  _quizCompetencyByLevel,
  quizCompetencyEvidence,
  quizDroppedPoints,
  quizResult,
  quizGivenPoints,
  quizSpelled,
  quizBlanksRight,
  quizMatchRight,
  quizOrderRight,
  quizNumberResult,
  _quizRightAnswer,
  _quizMarkAnswer,
  quizShortResult,
  QUIZ_POINTS_BACK,
  _quizFixed,
  _quizBlank,
  _quizMarkTry,
  _quizCompetencies,
  _quizScore,
  quizSuggestions,
  getCategoryWeights,
  getAssessmentWeight,
  _scoreBucket,
  _isScoredEvidence,
  courseShowsLetterGrades,
  _normalizeAssessmentEntryValue,
  _rubricLevelValue,
  _rubricCriterionMax,
  _isStandardCriterion,
  _rubricCriterionWeight,
  _rubricScoredCriteria,
  getRubricAssessmentScore,
  _rubricAssessmentPoints,
  _rubricFullPoints,
  _isRemovedCompetency,
  getAssessmentOverallScore,
  _factoredMeanLevel,
  getCategoryAverage,
  countsAsStepPercents,
  _levelPercents,
  _isLinearPercents,
  levelToPercent,
  _levelPoints,
  percentageToLetter,
  _assessmentPoints,
  COLUMN_STATUS_RULES,
  columnCountedValue,
  isScoreOutOfRange,
  getAssessmentGroupPercentage,
  assessmentCourseWorth,
  assessmentCategoryShare,
  formatShare,
  _categoryMode,
  _assessmentEarnedPossible,
  classAssessmentGroupGrade,
  _groupGrade,
  groupGradeGap,
  groupGradeDiff,
  groupGradeValue,
  startAndNow,
  studentGrowthLine,
  averageLevels,
  categoryCourseShares,
  nearestScoreLevel,
  _nearestStep,
  getRoundWholePercent,
  _roundPercent,
  _onPaper,
  _wholePercent,
  _oneDecimal,
  _figureText,
  getRecentScoreLimit,
  _lastScoredEntries,
  _criterionIndex,
  _rubricWholeIndex,
  _assessmentRubric,
  rubricWholeTagIds,
  rubricScoredTagIds,
  wholeRubricLevel,
  rubricCriteriaForTag,
  rubricCompetencyIds,
  competencyLevelFromCriteria,
  rubricCompetencyRowKeys,
  rubricRowScoreKeys,
  _columnScoreKeys,
  tagMarksByAssessment,
  countsTowardGrades,
  getCountedTagScores,
  _assessmentScoreBucket,
  sectionOverrideInView,
  folderAverageNote,
  getCoursesCountEqually,
  courseSubjectIds,
  evidenceChange,
  completionRing,
  _percentLevel,
  _levelAtPercent,
  levelBarPercent,
  levelFigure,
  levelChange,
  levelChangeAs,
  formatLevelAs,
  formatPointsOutOf,
  studentPointsReading,
  formatPointsPercent,
  levelText,
  REPORTING_BASES,
  REPORTING_BASIS_TEXT,
  REPORTING_BASIS_NOTE,
  _reportTermId,
  reportingBasis,
  studentGradeBadges,
  levelCode,
  scoreLevelCode,
  studentRosterBadges,
  studentOverallSortValue,
  classGradeSummary,
  reportName,
  MONTH_AGO_DAYS,
  monthAgoDate,
  _readAsOfDate,
  _nowAndMonthAgo,
  _wordLevel,
  skillMonthChange,
  gradeMonthChange,
  gradeOverYear,
  nextStepLevel,
  competencyMonthlyAverages,
  levelMoveText,
  classColumnAverageText,
  formatColumnAverageLevel,
  nextLetterBand,
  classGradeDistribution,
  formatCoursePercent,
  previewCalcMethodChange,
  previewCompetencyRemoval,
  previewFolderCountChange,
  previewLearningMapChange,
  previewCoursesEqualChange,
  _previewOverallChange,
  medianOf,
  classColumnSpread,
  _spreadBand,
  classColumnLevelCounts,
  levelBands,
  _gridRow,
  classRubricGrid,
  classCompetencyGrid,
  classColumnStatusCounts,
  classFeedbackCounts,
  _scoreKind,
  earlierInCategory,
  pointsBands,
  completionCounts,
  DIBELS_RANK,
  dibelsClassResults,
  assessmentCourseShare,
  classSpreadText,
  classColumnAverageShortText,
  classPointsAverageText,
  classSpreadFigureText,
  classSpreadRangeText,
  Calc,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _tagScoresCache: { get: () => _tagScoresCache, set: value => (_tagScoresCache = value) },
  _criterionIndexCache: { get: () => _criterionIndexCache, set: value => (_criterionIndexCache = value) },
  _tagProfCache: { get: () => _tagProfCache, set: value => (_tagProfCache = value) },
  _awCache: { get: () => _awCache, set: value => (_awCache = value) },
  _assessMapCache: { get: () => _assessMapCache, set: value => (_assessMapCache = value) },
  _assessmentOverallCache: { get: () => _assessmentOverallCache, set: value => (_assessmentOverallCache = value) },
  _categoryAvgCache: { get: () => _categoryAvgCache, set: value => (_categoryAvgCache = value) },
  _courseLetterCache: { get: () => _courseLetterCache, set: value => (_courseLetterCache = value) },
  _countedScoresCache: { get: () => _countedScoresCache, set: value => (_countedScoresCache = value) },
  _scoreSet: { get: () => _scoreSet, set: value => (_scoreSet = value) },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  withReturnedOnly: { get: () => withReturnedOnly, set: value => (withReturnedOnly = value), configurable: true },
  _scaleOverride: { get: () => _scaleOverride, set: value => (_scaleOverride = value) },
  _scoreRead: { get: () => _scoreRead, set: value => (_scoreRead = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  setActiveTerm: { get: () => setActiveTerm, set: value => (setActiveTerm = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getActiveTerm: { get: () => getActiveTerm, set: value => (getActiveTerm = value), configurable: true },
  assessmentInYearToDate: {
    get: () => assessmentInYearToDate,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (assessmentInYearToDate = value),
    configurable: true,
  },
  assessmentInTermWindow: {
    get: () => assessmentInTermWindow,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (assessmentInTermWindow = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  previousReportTerm: { get: () => previousReportTerm, set: value => (previousReportTerm = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  readAsOfTerm: { get: () => readAsOfTerm, set: value => (readAsOfTerm = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  clearProfCache: { get: () => clearProfCache, set: value => (clearProfCache = value), configurable: true },
  _sameDatePieceOrder: {
    get: () => _sameDatePieceOrder,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_sameDatePieceOrder = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  samePieceDateOrder: { get: () => samePieceDateOrder, set: value => (samePieceDateOrder = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  pointsToProf: { get: () => pointsToProf, set: value => (pointsToProf = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  courseHasEnded: { get: () => courseHasEnded, set: value => (courseHasEnded = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  classColumnAverage: { get: () => classColumnAverage, set: value => (classColumnAverage = value), configurable: true },
  getClassPointsAverage: {
    get: () => getClassPointsAverage,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getClassPointsAverage = value),
    configurable: true,
  },
  assessmentGroupGrade: {
    get: () => assessmentGroupGrade,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (assessmentGroupGrade = value),
    configurable: true,
  },
  rubricCriterionLevel: {
    get: () => rubricCriterionLevel,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (rubricCriterionLevel = value),
    configurable: true,
  },
  nearestScoreLevelName: {
    get: () => nearestScoreLevelName,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (nearestScoreLevelName = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  printedLevel: { get: () => printedLevel, set: value => (printedLevel = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  roundLevel: { get: () => roundLevel, set: value => (roundLevel = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  wholePercent: { get: () => wholePercent, set: value => (wholePercent = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  oneDecimal: { get: () => oneDecimal, set: value => (oneDecimal = value), configurable: true },
  getCourseLetterData: {
    get: () => getCourseLetterData,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getCourseLetterData = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _calcGroup: { get: () => _calcGroup, set: value => (_calcGroup = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  calcProficiency: { get: () => calcProficiency, set: value => (calcProficiency = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getTagScores: { get: () => getTagScores, set: value => (getTagScores = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getTagProficiency: { get: () => getTagProficiency, set: value => (getTagProficiency = value), configurable: true },
  getSectionProficiency: {
    get: () => getSectionProficiency,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getSectionProficiency = value),
    configurable: true,
  },
  getSectionProficiencyRaw: {
    get: () => getSectionProficiencyRaw,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getSectionProficiencyRaw = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getSectionOverride: { get: () => getSectionOverride, set: value => (getSectionOverride = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  setSectionOverride: { get: () => setSectionOverride, set: value => (setSectionOverride = value), configurable: true },
  getGroupProficiency: {
    get: () => getGroupProficiency,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getGroupProficiency = value),
    configurable: true,
  },
  getOverallProficiency: {
    get: () => getOverallProficiency,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getOverallProficiency = value),
    configurable: true,
  },
  getFoldersCountAsOne: {
    get: () => getFoldersCountAsOne,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getFoldersCountAsOne = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  folderCountsAsOne: { get: () => folderCountsAsOne, set: value => (folderCountsAsOne = value), configurable: true },
  rollUpSectionLevels: {
    get: () => rollUpSectionLevels,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (rollUpSectionLevels = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  calcLetterGrade: { get: () => calcLetterGrade, set: value => (calcLetterGrade = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getSectionTrend: { get: () => getSectionTrend, set: value => (getSectionTrend = value), configurable: true },
  sectionCountedEvidence: {
    get: () => sectionCountedEvidence,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (sectionCountedEvidence = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  inCountingOrder: { get: () => inCountingOrder, set: value => (inCountingOrder = value), configurable: true },
  getSectionEvidenceCount: {
    get: () => getSectionEvidenceCount,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getSectionEvidenceCount = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getFocusAreas: { get: () => getFocusAreas, set: value => (getFocusAreas = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getCompletionPct: { get: () => getCompletionPct, set: value => (getCompletionPct = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  describeCalcMethod: { get: () => describeCalcMethod, set: value => (describeCalcMethod = value), configurable: true },
  getSectionGrowthData: {
    get: () => getSectionGrowthData,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getSectionGrowthData = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  courseGradeMode: { get: () => courseGradeMode, set: value => (courseGradeMode = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  formatLevel: { get: () => formatLevel, set: value => (formatLevel = value), configurable: true },
  assessmentCellValue: {
    get: () => assessmentCellValue,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (assessmentCellValue = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  levelWord: { get: () => levelWord, set: value => (levelWord = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  studentLevelText: { get: () => studentLevelText, set: value => (studentLevelText = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  studentMarkText: { get: () => studentMarkText, set: value => (studentMarkText = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  studentLevelChange: { get: () => studentLevelChange, set: value => (studentLevelChange = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  studentGradeText: { get: () => studentGradeText, set: value => (studentGradeText = value), configurable: true },
  studentGroupGradeText: {
    get: () => studentGroupGradeText,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (studentGroupGradeText = value),
    configurable: true,
  },
  studentLevelBarPercent: {
    get: () => studentLevelBarPercent,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (studentLevelBarPercent = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  studentLevelStep: { get: () => studentLevelStep, set: value => (studentLevelStep = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  viewedReportTerm: { get: () => viewedReportTerm, set: value => (viewedReportTerm = value), configurable: true },
  studentGradeSummary: {
    get: () => studentGradeSummary,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (studentGradeSummary = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _classGradeMeans: { get: () => _classGradeMeans, set: value => (_classGradeMeans = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  classGradeChange: { get: () => classGradeChange, set: value => (classGradeChange = value), configurable: true },
  competencyDistribution: {
    get: () => competencyDistribution,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (competencyDistribution = value),
    configurable: true,
  },
  renderGrowthSparkline: {
    get: () => renderGrowthSparkline,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (renderGrowthSparkline = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  calcMethodExample: { get: () => calcMethodExample, set: value => (calcMethodExample = value), configurable: true },
});
