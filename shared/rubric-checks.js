// @ts-check
/* rubric-checks.js — the level rule for Advanced Rubrics.
 *
 * An Advanced Rubric's level cells hold checkboxes as well as a descriptor
 * (criterion.checks: [{ id, level 1..4, label, displayOrder }]; 1..6 on a
 * Six-Point rubric, whose levels are its six scores). While
 * scoring, the teacher ticks what they saw and FullVision suggests the
 * level: the highest level whose boxes are all ticked. A level with no
 * boxes is never suggested.
 *
 * Nothing records whether a level came from the checks or by hand (Rubric
 * Bank plan §5, decided 2026-10-22). Instead a tick compares the level the
 * student has with what the boxes suggested before the tick: if they matched,
 * or no level was set, the new suggestion replaces it; if not, the teacher
 * picked that level and it stays until they clear it.
 *
 * Pure functions over the criterion and the ticked ids: no data is read or
 * written here. shared/data.js keeps the ticks (getRubricCheckIds,
 * setRubricCheck); the scoring UI writes the level it gets back.
 */
/**
 * @typedef {{ id: string, level: number | string, label?: string, displayOrder?: number | string }} RubricCheck
 * @typedef {{ checks?: RubricCheck[] | null }} RubricCheckCriterion
 * @typedef {Set<string> | string[] | string | null | undefined} RubricTicked
 */
export const RubricChecks = (function () {
  'use strict';

  // Six-Point rubrics (shared/rubric-scale.js) use levels 5 and 6 as well; a
  // four-level rubric has no boxes there, so it never reaches them.
  var LEVELS = [6, 5, 4, 3, 2, 1];

  /** @param {RubricTicked} ticked @returns {Set<string>} */
  function _ids(ticked) {
    if (!ticked) return new Set();
    if (ticked instanceof Set) return ticked;
    return new Set(Array.isArray(ticked) ? ticked : [ticked]);
  }

  /* The checkboxes of one level, in display order. */
  /** @param {RubricCheckCriterion | null | undefined} criterion @param {number | string} level */
  function checksAt(criterion, level) {
    return ((criterion && criterion.checks) || [])
      .filter(function (check) {
        return check && Number(check.level) === Number(level);
      })
      .slice()
      .sort(function (a, b) {
        return (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0);
      });
  }

  /** @param {RubricCheckCriterion | null | undefined} criterion */
  function hasChecks(criterion) {
    return !!(criterion && criterion.checks && criterion.checks.length);
  }

  /* The level the ticked boxes suggest: the highest level whose boxes are all
     ticked, or 0 when no level is complete. */
  /** @param {RubricCheckCriterion | null | undefined} criterion @param {RubricTicked} ticked */
  function suggestedLevel(criterion, ticked) {
    var on = _ids(ticked);
    for (var i = 0; i < LEVELS.length; i++) {
      var level = LEVELS[i];
      var boxes = checksAt(criterion, level);
      if (!boxes.length) continue;
      var all = boxes.every(function (check) {
        return on.has(check.id);
      });
      if (all) return level;
    }
    return 0;
  }

  /* The level to write after a tick or untick: `currentLevel` is the level
     the student has now (0 or null for none), `tickedBefore` the ticked ids
     before this change and `tickedAfter` the ticked ids after it. Returns
     the new suggestion when the current level was unset or came from the
     boxes, else the current level; 0 means no level. */
  /** @param {RubricCheckCriterion | null | undefined} criterion @param {number | string | null | undefined} currentLevel @param {RubricTicked} tickedBefore @param {RubricTicked} tickedAfter */
  function levelAfterTick(criterion, currentLevel, tickedBefore, tickedAfter) {
    var current = Number(currentLevel) || 0;
    var before = suggestedLevel(criterion, tickedBefore);
    var after = suggestedLevel(criterion, tickedAfter);
    if (current === 0 || current === before) return after;
    return current;
  }

  /* How many of a criterion's boxes are ticked: { ticked, total }. */
  /** @param {RubricCheckCriterion | null | undefined} criterion @param {RubricTicked} ticked */
  function tickedCount(criterion, ticked) {
    var on = _ids(ticked);
    var checks = (criterion && criterion.checks) || [];
    var n = 0;
    checks.forEach(function (check) {
      if (check && on.has(check.id)) n++;
    });
    return { ticked: n, total: checks.length };
  }

  /* Every checkbox in a rubric, for "{n} Criteria · {k} Checkboxes". */
  /** @param {{ criteria?: RubricCheckCriterion[] | null } | null | undefined} rubric */
  function countChecks(rubric) {
    return ((rubric && rubric.criteria) || []).reduce(function (sum, criterion) {
      return sum + (((criterion && criterion.checks) || []).length || 0);
    }, 0);
  }

  return {
    checksAt: checksAt,
    hasChecks: hasChecks,
    suggestedLevel: suggestedLevel,
    levelAfterTick: levelAfterTick,
    tickedCount: tickedCount,
    countChecks: countChecks,
  };
})();

window.RubricChecks = RubricChecks; // bridge until the classic files that read it import it
