// @ts-check
/* data-course-list.ts — The class list's reading and saving, the teacher's settings, the class that is open, and whether it is archived.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { bumpGradeData } from './grade-version.ts';
import { _loadCoursesFromLS, _saveCopy } from './data-local-copies.ts';

// Score and status saves: one score cell, one status, sent to the server (part) is in shared/data-write-scores.js.

// Report notes: rubric criterion notes, competency comments, overall comment, note for the report is in shared/data-report-notes.js.

/* The small shared helpers (cssColor, displayName, formatDate, uid, _rpcRows, _isUuid and the rest)
   are in shared/data-utilities.js, which loads just before this file. */

/* ══════════════════════════════════════════════════════════════════
   Courses — cache-through
   ══════════════════════════════════════════════════════════════════ */
export function loadCourses() {
  // If cache is populated (initAllCourses was called), use it
  if (_cache.courses) return _cache.courses;
  // Otherwise fall back to localStorage (pre-init or file:// mode)
  return _loadCoursesFromLS();
}
export function saveCourses(obj: Record<string, FvCourse>) {
  bumpGradeData();
  _cache.courses = obj;
  COURSES = obj;
  _saveCopy('courses', null, JSON.stringify(obj)); // each save site sends its own change (updateCourse, createCourse)
  // The grade level sets the course %'s rounding, and the method and grading style are read from the class too.
}

/* Classes and reporting terms (createCourse, updateCourse, deleteCourseData, getReportingTerms, setActiveCourse, switchActiveCourse, getPickerCourses) are in
   shared/data-courses-terms.js, which loads just after this file. What runs while this file loads stays here: COURSES, loadCourses, saveCourses, getActiveCourse, isCourseArchived. */

/* The BC curriculum index (CURRICULUM_INDEX, buildLearningMapFromTags) is in shared/data-curriculum-index.js. */

/* The learning map (getLearningMap, saveLearningMap, _persistLearningMapToCanonical, competency groups, sections and tags)
   is in shared/data-learning-map.js, which loads just after this file. */

/* Modules (getModules, saveModules, getModuleById) are in shared/data-student-records.js, which loads just after this file. */

// Score and status saves: one score cell, one status, sent to the server (part) is in shared/data-write-scores.js.

// Points-mode helpers, assignment statuses, group grading (part) is in shared/data-scoring.js.

/* Student cards (listStudentCards, makeStudentCards, Cards Work Until) are in shared/data-student-cards.js, which loads just after this file. */

/* Rubrics (getRubrics, saveRubrics, _persistRubricsToCanonical, getRubricChecks, moveRubricScores, setRubricPrints, competency descriptors, deleteRubric)
   are in shared/data-rubrics.js, which loads just after this file. _noteRubricsSet stays here, beside the scores it serves. */

/* ══════════════════════════════════════════════════════════════════
   Core data accessors — cache-through
   ══════════════════════════════════════════════════════════════════ */
export function getConfig() {
  if (_cache.config !== null) return _cache.config;
  try {
    return JSON.parse(localStorage.getItem('gb-config') as string) || {};
  } catch (e) {
    console.warn('Config parse fallback:', e);
    return {};
  }
}

// Points-mode helpers, assignment statuses, group grading (part) is in shared/data-scoring.js.

/* ── Active Course ──────────────────────────────────────────── */
export function getActiveCourse() {
  const cfg = getConfig();
  if (cfg.activeCourse && COURSES[cfg.activeCourse] && !isCourseArchived(cfg.activeCourse)) return cfg.activeCourse;
  const ids = Object.keys(COURSES);
  const firstActive = ids.find(function (cid) {
    return !isCourseArchived(cid);
  });
  return firstActive || (ids.length > 0 ? ids[0] : null);
}

export function isCourseArchived(cid: string) {
  return !!(cid && COURSES && COURSES[cid] && COURSES[cid].archived);
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  loadCourses,
  saveCourses,
  getConfig,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getActiveCourse: { get: () => getActiveCourse, set: value => (getActiveCourse = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  isCourseArchived: { get: () => isCourseArchived, set: value => (isCourseArchived = value), configurable: true },
});
