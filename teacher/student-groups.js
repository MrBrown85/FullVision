// @ts-check
/* student-groups.js — the Student page's groups of assessments (the Grades tab's Group By), not groups of students.
   Moved from teacher/page-student.js on 2026-11-12. */
import { esc } from '../shared/html.js';

/** @typedef {{ key: string, name: string | undefined, assessments: FvAssessment[], category?: FvCategory, rubric?: FvRubric }} AssessmentGroup */

export const StudentGroups = (function () {
  'use strict';

  /* ── Groups of assessments (the Grades tab's Group By) ── */
  // Types in the form's order (ASSESSMENT_TYPES, shared/constants.js); Audio reads as Oral.
  var TYPE_ORDER = ASSESSMENT_TYPES.concat(ASSESSMENT_TYPES_RETIRED);
  function _typeLabel(/** @type {unknown} */ t) {
    return assessmentTypeLabel(t);
  }

  function _rubricIdOf(/** @type {FvAssessment} */ a) {
    return isPointsScored(a) ? '' : a.rubricId || a.rubric_id || '';
  }

  /* A category group takes its category's Calculation (Total Points or
     Average of Percentages); a module, type or rubric group is points. */
  function _groupCalcMode(/** @type {{ category?: FvCategory } | null | undefined} */ g) {
    return g && g.category ? categoryCalcMode(g.category) : 'points';
  }

  /* Assessments sorted into groups by category, module, assignment type or
     rubric, in the class's own order, with the ones in no group last. Each
     group is { key, name, assessments, category?, rubric? }; empty groups
     are left out. */
  function _assessGroups(
    /** @type {string} */ cid,
    /** @type {FvAssessment[]} */ assessments,
    /** @type {string} */ by,
  ) {
    var /** @type {AssessmentGroup[]} */ groups = [];
    /**
     * @param {string} key
     * @param {string | undefined} name
     * @param {{ category?: FvCategory, rubric?: FvRubric }} [extra]
     */
    var add = function (key, name, extra) {
      var list = assessments.filter(function (a) {
        return _groupKeyOf(cid, a, by) === key;
      });
      if (list.length) groups.push(Object.assign({ key: key, name: name, assessments: list }, extra || {}));
    };
    if (by === 'category') {
      (getCategories(cid) || []).forEach(function (/** @type {FvCategory} */ cat) {
        add(cat.id, cat.name, { category: cat });
      });
      add('', 'No Category');
    } else if (by === 'module') {
      (getModules(cid) || []).forEach(function (/** @type {{ id: string, name?: string }} */ m) {
        add(m.id, m.name || 'Untitled Module');
      });
      add('', 'No Module');
    } else if (by === 'type') {
      var /** @type {string[]} */ seen = [];
      assessments.forEach(function (a) {
        var t = assessmentTypeOf(a);
        if (t && seen.indexOf(t) < 0) seen.push(t);
      });
      seen.sort(function (x, y) {
        var ix = TYPE_ORDER.indexOf(x);
        var iy = TYPE_ORDER.indexOf(y);
        if (ix < 0 && iy < 0) return x.localeCompare(y);
        if (ix < 0) return 1;
        if (iy < 0) return -1;
        return ix - iy;
      });
      seen.forEach(function (t) {
        add(t, _typeLabel(t));
      });
      add('', 'No Type');
    } else if (by === 'rubric') {
      var /** @type {string[]} */ ids = [];
      assessments.forEach(function (a) {
        var r = _rubricIdOf(a);
        if (r && ids.indexOf(r) < 0) ids.push(r);
      });
      ids.forEach(function (rid) {
        var rubric = getRubricById(cid, rid);
        add(rid, (rubric && rubric.name) || 'Rubric', { rubric: rubric });
      });
      add('', 'No Rubric');
    }
    return groups;
  }

  function _groupKeyOf(/** @type {string} */ cid, /** @type {FvAssessment} */ a, /** @type {string} */ by) {
    if (by === 'category') return getAssessmentCategoryId(a) || '';
    if (by === 'module') {
      var mid = a.moduleId || '';
      return mid &&
        (getModules(cid) || []).some(function (/** @type {{ id: string, name?: string }} */ m) {
          return m.id === mid;
        })
        ? mid
        : '';
    }
    if (by === 'type') return assessmentTypeOf(a);
    if (by === 'rubric') return _rubricIdOf(a);
    return '';
  }

  /* A group grade as a tinted pill, as the class shows grades. */
  function _gradePill(/** @type {{ level: number, text: string } | null | undefined} */ g) {
    return '<span class="stu-level stu-level-' + (g ? g.level : 0) + '">' + esc(g ? g.text : '\u2014') + '</span>';
  }

  return {
    typeLabel: _typeLabel,
    groupCalcMode: _groupCalcMode,
    assessGroups: _assessGroups,
    gradePill: _gradePill,
  };
})();

window.StudentGroups = StudentGroups; // bridge until the classic files that read it import it
