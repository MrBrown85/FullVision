// @ts-check
/* data-shape-upgrades.js — Student Migration. Moved from shared/data.js
   on 2026-12-03 with scripts/split/cut.mjs, as text, unchanged. A plain script: it
   loads right before data.js on every page that loads that. */

/* ── Student Migration ─────────────────────────────────────── */
import { ClassCopies } from './class-copies.js';
import { _scoreEntriesByKey } from './data-report-notes.js';

/**
 * @param {FvStudent} st
 */
export function migrateStudent(st) {
  if (typeof st.designation === 'string' && st.designation) {
    st.designations = [st.designation];
    delete st.designation;
  }
  st.designations = st.designations || [];
  if (st.firstName !== undefined) return st;
  var parts = (st.name || '').trim().split(/\s+/);
  st.firstName = parts[0] || '';
  st.lastName = parts.slice(1).join(' ') || '';
  st.sortName = (st.lastName + ' ' + st.firstName).trim();
  st.studentNumber = st.studentNumber || '';
  st.dateOfBirth = st.dateOfBirth || '';
  st.email = st.email || '';
  st.attendance = st.attendance || [];
  delete st.name;
  return st;
}
export function migrateAllStudents() {
  Object.keys(COURSES).forEach(function (cid) {
    var students = getStudents(cid);
    if (
      students.length &&
      students.some(
        /** @param {FvStudent} s */ function (s) {
          return s.firstName === undefined;
        },
      )
    ) {
      saveStudents(cid, students.map(migrateStudent));
    }
  });
}

/**
 * @param {FvStudent[]} arr
 * @param {string} mode
 * @param {string} [cid]
 */
export function sortStudents(arr, mode, cid) {
  var c = arr.slice();
  if (mode === 'firstName') {
    return c.sort(
      /** @param {FvStudent} a @param {FvStudent} b */ function (a, b) {
        return (
          (a.firstName || '').localeCompare(b.firstName || '') || (a.lastName || '').localeCompare(b.lastName || '')
        );
      },
    );
  }
  if (mode === 'proficiency' && cid) {
    /** @type {Record<string, number>} */
    var profMap = {};
    c.forEach(
      /** @param {FvStudent} st */ function (st) {
        profMap[st.id] = getOverallProficiency(cid, st.id) || 0;
      },
    );
    return c.sort(
      /** @param {FvStudent} a @param {FvStudent} b */ function (a, b) {
        return profMap[b.id] - profMap[a.id];
      },
    );
  }
  if (mode === 'missing' && cid) {
    var statuses = getAssignmentStatuses(cid);
    var assessments = getAssessments(cid);
    /** @type {Record<string, number>} */
    var missingMap = {};
    c.forEach(
      /** @param {FvStudent} st */ function (st) {
        missingMap[st.id] = assessments.filter(
          /** @param {FvAssessment} a */ function (a) {
            return statuses[st.id + ':' + a.id] === 'NS';
          },
        ).length;
      },
    );
    return c.sort(
      /** @param {FvStudent} a @param {FvStudent} b */ function (a, b) {
        return missingMap[b.id] - missingMap[a.id];
      },
    );
  }
  // Lowest grade first, as the class is set to grade: percent for a Letter
  // class, proficiency otherwise. Students with no grade yet go last.
  if (mode === 'gradeLow' && cid) {
    var letter = courseGradeMode(cid) === 'letter';
    /** @type {Record<string, number | null>} */
    var gradeMap = {};
    c.forEach(
      /** @param {FvStudent} st */ function (st) {
        var v = letter ? getCourseLetterData(cid, st.id).R : getOverallProficiency(cid, st.id);
        gradeMap[st.id] = v > 0 ? v : null;
      },
    );
    return c.sort(
      /** @param {FvStudent} a @param {FvStudent} b */ function (a, b) {
        var va = gradeMap[a.id];
        var vb = gradeMap[b.id];
        if (va === null || vb === null) return Number(va === null) - Number(vb === null);
        return va - vb;
      },
    );
  }
  if (mode === 'flagged' && cid) {
    var flags = getFlags(cid);
    return c.sort(
      /** @param {FvStudent} a @param {FvStudent} b */ function (a, b) {
        return (flags[b.id] ? 1 : 0) - (flags[a.id] ? 1 : 0);
      },
    );
  }
  if (mode === 'lastObserved' && cid) {
    /** @type {Record<string, string>} */
    var lastObsMap = {};
    c.forEach(
      /** @param {FvStudent} st */ function (st) {
        var obs = getStudentQuickObs(cid, st.id);
        lastObsMap[st.id] = obs.length ? obs[0].created : '';
      },
    );
    return c.sort(
      /** @param {FvStudent} a @param {FvStudent} b */ function (a, b) {
        return (lastObsMap[b.id] || '').localeCompare(lastObsMap[a.id] || '');
      },
    );
  }
  return c.sort(
    /** @param {FvStudent} a @param {FvStudent} b */ function (a, b) {
      return (a.lastName || '').localeCompare(b.lastName || '') || (a.firstName || '').localeCompare(b.firstName || '');
    },
  );
}

/* What a scores object was moved under: the class's rubrics, and which work
   is scored on which rubric (as _rubricLegacyKeyIndex picks it). Read from
   the list itself, so a rubric given to work in any way (the assessment
   form, a linked copy's edit, another tab, a load) is seen. */
/**
 * @param {string} cid
 */
export function _rubricKeySig(cid) {
  return _rubricWorkSig(cid, _rubricsRev[cid] || 0); // shared/data-assessments.js: built only when they change
}
/* Rubric work whose criteria feed competencies: { assessmentId: criteria }
   and, per assessment, the competency ids an old entry would sit under. */
/**
 * @param {string} cid
 */
export function _rubricLegacyKeyIndex(cid) {
  /** @type {Record<string, import('../types/strict/L2-19').FeedingCriterion[]>} */
  var byAssessment = {};
  /** @type {Record<string, import('../types/strict/L2-19').RowSet>} */
  var legacyTags = {};
  (getAssessments(cid) || []).forEach(
    /** @param {FvAssessment} a */ function (a) {
      var rubricId = a && (a.rubricId || a.rubric_id);
      if (!rubricId || isPointsScored(a)) return;
      var rubric = getRubricById(cid, rubricId);
      /** @type {import('../types/strict/L2-19').FeedingCriterion[]} */
      var criteria = ((rubric && rubric.criteria) || []).filter(
        /** @param {FvCriterion} c */ function (c) {
          return c && c.id && c.tagIds && c.tagIds.length;
        },
      );
      if (!criteria.length) return;
      byAssessment[a.id] = criteria;
      /** @type {import('../types/strict/L2-19').RowSet} */
      var tags = {};
      criteria.forEach(
        /** @param {import('../types/strict/L2-19').FeedingCriterion} c */ function (c) {
          c.tagIds.forEach(
            /** @param {string} t */ function (t) {
              tags[t] = true;
            },
          );
        },
      );
      legacyTags[a.id] = tags;
    },
  );
  return { byAssessment: byAssessment, legacyTags: legacyTags };
}
// Whether any entry still sits under a competency on rubric work.
/**
 * @param {Record<string, KeyedEntry[]>} scores
 * @param {Record<string, import('../types/strict/L2-19').RowSet>} legacyTags
 */
export function _hasLegacyRubricKeys(scores, legacyTags) {
  return Object.keys(scores).some(function (sid) {
    var entries = scores[sid];
    return (
      Array.isArray(entries) &&
      entries.some(
        /** @param {import('../types/strict/L2-19').KeyedEntry} e */ function (e) {
          return e && legacyTags[e.assessmentId] && legacyTags[e.assessmentId][e.tagId];
        },
      )
    );
  });
}
/**
 * @template {Record<string, KeyedEntry[]>} T
 * @param {string} cid
 * @param {T} scores
 * @returns {T}
 */
export function _migrateRubricScoreKeys(cid, scores) {
  if (!scores || typeof scores !== 'object') return scores;
  var sig = _rubricKeySig(cid);
  if (_rubricKeyedScores.get(scores) === sig) return scores;
  var index = _rubricLegacyKeyIndex(cid);
  var byAssessment = index.byAssessment;
  // Nearly always: nothing old to move, found in one pass over the entries.
  if (!_hasLegacyRubricKeys(scores, index.legacyTags)) {
    _rubricKeyedScores.set(scores, sig);
    return scores;
  }
  _scoresApart['gb-scores-' + cid] = true; // entries move below, and nothing is saved here
  Object.keys(scores).forEach(function (sid) {
    var entries = scores[sid];
    if (!Array.isArray(entries) || !entries.length) return;
    /** @type {import('../types/strict/L2-19').KeyedEntry[]} */
    var added = [];
    /** @type {import('../types/strict/L2-19').KeyedEntry[]} */
    var drop = [];
    Object.keys(byAssessment).forEach(function (aid) {
      var own = entries.filter(
        /** @param {import('../types/strict/L2-19').KeyedEntry} e */ function (e) {
          return e && e.assessmentId === aid;
        },
      );
      if (!own.length) return;
      /** @type {import('../types/strict/L2-19').RowSet} */
      var tagOwned = {};
      byAssessment[aid].forEach(
        /** @param {import('../types/strict/L2-19').FeedingCriterion} c */ function (c) {
          c.tagIds.forEach(
            /** @param {string} t */ function (t) {
              tagOwned[t] = true;
            },
          );
          var has = own.find(
            /** @param {import('../types/strict/L2-19').KeyedEntry} e */ function (e) {
              return e.tagId === c.id;
            },
          );
          /** @type {import('../types/strict/L2-19').KeyedEntry | null} */
          var legacy = null;
          for (var i = 0; i < c.tagIds.length && !legacy; i++) {
            legacy =
              own.find(
                /** @param {import('../types/strict/L2-19').KeyedEntry} e */ function (e) {
                  return e.tagId === c.tagIds[i];
                },
              ) || null;
          }
          if (!legacy) return;
          if (!has) {
            added.push(Object.assign({}, legacy, { id: aid + ':' + c.id, tagId: c.id }));
            return;
          }
          // The criterion's own entry wins; a note only the old entry holds moves.
          ['critNote', 'critBeyond', 'critOwn'].forEach(function (field) {
            if (/** @type {KeyedEntry} */ (legacy)[field] && !(/** @type {KeyedEntry} */ (has)[field]))
              /** @type {KeyedEntry} */ (has)[field] = /** @type {KeyedEntry} */ (legacy)[field];
          });
        },
      );
      own.forEach(
        /** @param {import('../types/strict/L2-19').KeyedEntry} e */ function (e) {
          if (tagOwned[e.tagId]) drop.push(e);
        },
      );
    });
    if (!added.length && !drop.length) return;
    for (var i = entries.length - 1; i >= 0; i--) if (drop.indexOf(entries[i]) >= 0) entries.splice(i, 1);
    added.forEach(
      /** @param {import('../types/strict/L2-19').KeyedEntry} e */ function (e) {
        entries.push(e);
      },
    );
  });
  _rubricKeyedScores.set(scores, sig);
  return scores;
}
/**
 * @param {string} cid
 */
export function getScores(cid) {
  if (_cache.scores[cid] !== undefined) return _migrateRubricScoreKeys(cid, _cache.scores[cid]);
  try {
    return _migrateRubricScoreKeys(cid, JSON.parse(/** @type {string} */ (ClassCopies.get('scores', cid))) || {});
  } catch (e) {
    console.warn('Scores parse fallback:', e);
    return {};
  }
}
/* The data-loss guard's rule, as saveScores applies it below: saving `next`
   over `prev` (the saved copy) drops more than half the students or more
   than 70% of the entries. */
/**
 * @param {Record<string, unknown[]> | null | undefined} prev
 * @param {Record<string, unknown[]> | null | undefined} next
 * @param {number} [fillUndone]
 */
export function _scoreGuardDrop(prev, next, fillUndone) {
  var prevCount = prev ? Object.keys(prev).length : 0;
  var newCount = next ? Object.keys(next).length : 0;
  if (prevCount > 2 && newCount < prevCount * 0.5) return true;
  var prevEntries = 0,
    newEntries = 0;
  if (prev) for (var _ps in prev) prevEntries += (prev[_ps] || []).length;
  if (next) for (var _ns in next) newEntries += (next[_ns] || []).length;
  return prevEntries > 10 && newEntries + (fillUndone || 0) < prevEntries * 0.3;
}

/* The saved copy without the marks of work and students that are gone: on
   neither this tab's list nor the saved list. Delete Assessment takes them
   out of the saved copy, but that write can fail (storage full). Null while
   either list is empty or not loaded: then nothing counts as gone. */
/**
 * @param {string} cid
 * @param {Record<string, KeyedEntry[]>} prev
 */
export function _scoresOfLiveRows(cid, prev) {
  /** @param {string} field */
  function ids(field) {
    var mine = _cache[field][cid];
    var saved = _readCopy(_DATA_KEYS[field], cid, null);
    if (!Array.isArray(mine) || !mine.length || !Array.isArray(saved) || !saved.length) return null;
    /** @type {import('../types/strict/L2-19').RowSet} */
    var out = {};
    mine.concat(saved).forEach(
      /** @param {{ id?: string } | null} row */ function (row) {
        if (row && row.id) out[row.id] = true;
      },
    );
    return out;
  }
  var work = ids('assessments');
  var roster = ids('students');
  if (!work || !roster) return null;
  /** @type {Record<string, KeyedEntry[]>} */
  var out = {};
  Object.keys(prev).forEach(function (sid) {
    if (!(/** @type {Record<string, any>} */ (roster)[sid])) return;
    out[sid] = (prev[sid] || []).filter(
      /** @param {KeyedEntry} e */ function (e) {
        return e && /** @type {Record<string, any>} */ (work)[e.assessmentId];
      },
    );
  });
  return out;
}

// fillUndone: how many entries restoreScoreCells took out because the fill
// it undoes added them. Only those may take the entry count past the guard.
/**
 * @param {string} cid
 * @param {Record<string, FvScoreEntry[]>} obj
 * @param {number} [fillUndone]
 */
export function saveScores(cid, obj, fillUndone) {
  var kept = _keptText['gb-scores-' + cid];
  // `obj` is often this tab's memory, already changed: until it is saved
  // (the guard below can refuse it), the rule compares the whole class.
  _scoresApart['gb-scores-' + cid] = true;
  _applyIdRekeysToScores(cid, obj);
  // The baseline is read in the same key space as the scores, or a copy
  // saved with rubric scores under competencies would make every criterion
  // look new and every competency key look removed (a clear on the server).
  var prev = _migrateRubricScoreKeys(
    cid,
    _loadPersistedCourseFieldSnapshot('scores', cid, (_cache.scores && _cache.scores[cid]) || {}),
  );
  // Delete Assessment and Withdraw take their marks out of the saved copy,
  // but that write can fail (storage full). Marks of work and students that
  // are gone then do not count toward the guard, and are not sent as clears.
  var gone = _scoreGuardDrop(prev, obj, fillUndone) && _scoresOfLiveRows(cid, prev);
  if (gone && !_scoreGuardDrop(gone, obj, fillUndone)) prev = gone;
  else gone = null;
  var prevCount = prev ? Object.keys(prev).length : 0;
  var newCount = obj ? Object.keys(obj).length : 0;
  // What this tab had before this save: its own copy, in the same key space,
  // not the saved copy another tab may have written. The guard uses `prev`.
  var before = _keptValue(kept, prev);
  if (before !== prev) {
    _applyIdRekeysToScores(cid, before);
    before = _migrateRubricScoreKeys(cid, before);
  }
  // Group work: which linked members' grades this save changes (Group grading).
  var groupBefore = _groupWriteDepth ? null : _groupGradesIn(cid, before);
  // Block catastrophic saves: if student-count drops >50%, refuse to save.
  // This prevents empty/partial objects from wiping all grades.
  if (prevCount > 2 && newCount < prevCount * 0.5) {
    console.error(
      '[GUARD] BLOCKED scores save — student-count dropped from',
      prevCount,
      'to',
      newCount,
      '(>50% loss). This likely indicates a bug or corrupted state. Stack:',
      new Error().stack,
    );
    if (typeof showSyncToast === 'function') showSyncToast('Score save blocked — data loss prevented', 'error');
    return false;
  }
  // Also count total score entries for a more granular check
  var prevEntries = 0,
    newEntries = 0;
  if (prev) for (var _ps in prev) prevEntries += (prev[_ps] || []).length;
  if (obj) for (var _ns in obj) newEntries += (obj[_ns] || []).length;
  if (prevEntries > 10 && newEntries + (fillUndone || 0) < prevEntries * 0.3) {
    console.error(
      '[GUARD] BLOCKED scores save — entry-count dropped from',
      prevEntries,
      'to',
      newEntries,
      '(>70% loss). Stack:',
      new Error().stack,
    );
    if (typeof showSyncToast === 'function') showSyncToast('Score save blocked — data loss prevented', 'error');
    return false;
  }
  var gradesWere = _gradeBefore(cid, 'scores');
  var lsOk = _saveCourseField('scores', cid, obj);
  _gradeAfter(cid, gradesWere, obj);
  var refused = false;
  if (_writesEnabled()) {
    var refusals = _writeRefusals;
    var baseline = _migrateRubricScoreKeys(cid, _serverStateOr('scores', cid, before));
    if (gone) baseline = _scoresOfLiveRows(cid, baseline) || baseline;
    persistScoreDiffToCanonical(cid, baseline, obj || {});
    _dismissOverriddenScoreWrites(cid, baseline, obj || {});
    _rememberServerState('scores', cid, obj || {});
    // A refused write's cell goes back in the baseline (_onWriteRefused).
    refused = _writeRefusals !== refusals;
  }
  if (groupBefore) _syncChangedGroups(cid, groupBefore, obj || {});
  return refused ? false : lsOk;
}

/* Undo for a fill: put back only the cells it changed (`before` against
   `after`, both copies of the class's scores) that still hold what it
   wrote. Anything scored since, on this work or any other, stays.
   A cell is compared by its score and +/− only: a refresh from the server
   a few seconds after the fill rebuilds every entry with the server's id
   and dates, and the cell still holds what the fill wrote. A proficiency 0
   and no entry are the same unscored cell (the server deletes a 0). */
/**
 * @param {string} cid
 * @param {Record<string, FvScoreEntry[]>} before
 * @param {Record<string, FvScoreEntry[]>} after
 */
export function restoreScoreCells(cid, before, after) {
  var now = getScores(cid);
  var next = structuredClone(now);
  var was = _scoreEntriesByKey(before);
  var made = _scoreEntriesByKey(after);
  var cur = _scoreEntriesByKey(next);
  /** @param {{ sid: string, entry: FvScoreEntry & { assessmentId: string } } | undefined} x */
  var value = function (x) {
    if (!x || !isScoreEntered(_assessmentById(cid, x.entry.assessmentId), x.entry)) return '';
    // A points score's own total is part of it (a quiz's Confirm writes it, 2026120502).
    var own = Number(x.entry.outOf) > 0 ? Number(x.entry.outOf) : '';
    return String(Number(x.entry.score)) + ':' + (x.entry.mod || 0) + ':' + own;
  };
  var removed = 0;
  /** @param {{ sid: string, entry: FvScoreEntry & { assessmentId: string } } | undefined} x @param {{ sid: string, entry: FvScoreEntry & { assessmentId: string } } | undefined} y */
  var same = function (x, y) {
    return value(x) === value(y);
  };
  Object.keys(Object.assign({}, was, made)).forEach(function (key) {
    if (same(was[key], made[key]) || !same(cur[key], made[key])) return;
    var sid = (was[key] || made[key]).sid;
    var list = next[sid] || (next[sid] = []);
    var at = cur[key] ? list.indexOf(cur[key].entry) : -1;
    if (at < 0) {
      if (was[key]) list.push(structuredClone(was[key].entry));
      return;
    }
    var entry = list[at];
    // Proficiency work the fill scored goes back to 0, unscored, as a click
    // that clears a level leaves it. On points and Complete/Incomplete work
    // 0 is a score, so an entry the fill added goes, and saveScores is told
    // how many so its data-loss guard allows that drop and no more.
    if (!was[key] && isPointsScored(_assessmentById(cid, entry.assessmentId))) {
      list.splice(at, 1);
      removed++;
    } else {
      entry.score = was[key] ? was[key].entry.score : 0;
      if (was[key] && was[key].entry.mod) entry.mod = was[key].entry.mod;
      else delete entry.mod;
      if (was[key] && Number(was[key].entry.outOf) > 0) entry.outOf = Number(was[key].entry.outOf);
      else delete entry.outOf;
    }
  });
  saveScores(cid, next, removed);
  if (getScores(cid) === next) persistScoreDiffToCanonical(cid, now, next);
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  migrateStudent,
  _rubricKeySig,
  _rubricLegacyKeyIndex,
  _hasLegacyRubricKeys,
  _migrateRubricScoreKeys,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  migrateAllStudents: { get: () => migrateAllStudents, set: value => (migrateAllStudents = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  sortStudents: { get: () => sortStudents, set: value => (sortStudents = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getScores: { get: () => getScores, set: value => (getScores = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  saveScores: { get: () => saveScores, set: value => (saveScores = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  restoreScoreCells: { get: () => restoreScoreCells, set: value => (restoreScoreCells = value), configurable: true },
});

/** @typedef {import('../types/strict/L2-19').KeyedEntry} KeyedEntry */
