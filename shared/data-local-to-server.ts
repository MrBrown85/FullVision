// @ts-check
/* data-local-to-server.ts — Moving a class made on this device to the server.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { saveReturnSettings } from './data-draft-returned.ts';
import { ClassCopies } from './class-copies.ts';
import { _moveWithNeverSent } from './withdrawn-never-sent.ts';
import { _DATA_KEYS } from './data-state.ts';
import { _forgetServerState } from './data-server-baseline.ts';
import { _saveCopy } from './data-local-copies.ts';
import { getConfig } from './data-course-list.ts';

// Landing: the first load, the saved class list, and degraded mode (part) is in shared/data-landing.js.

/* Migrate course-scoped data from a local placeholder cid to the canonical
   UUID returned by create_course (P6.2). The save-function diff path
   compares "what's persisted under this cid" (prev) vs. "what's being
   written" (next); if we migrated LS straight across, prev would equal next
   and the diff would dispatch nothing. So we (a) capture the user's edits
   into a snapshot, (b) clear LS + cache for both ids, (c) re-call each save
   with the snapshot — the diff now sees empty→edits and dispatches full
   inserts to the canonical store. */
export function _migrateCourseDataLocalToCanonical(localId: string, canonicalId: string) {
  if (!localId || !canonicalId || localId === canonicalId) return;
  _movePrintedCopies(localId, canonicalId);
  // Draft and Returned: the saves replayed below are the class's own data
  // moving, not grading. The rule stands aside; the rows move as they are.
  _movingClass = true;
  try {
    _moveWithNeverSent(localId, canonicalId, _moveCourseDataLocalToCanonical); // and its withdrawn students
  } finally {
    _movingClass = false;
  }
}
/* The list of printed copies (teacher/report-issues.ts) follows its class, so the dot counts them and they are sent. */
function _movePrintedCopies(localId: string, canonicalId: string) {
  const at = (cid: string) => ClassCopies.parsed<import('../types/strict/L2-23').RiEntry[]>('report-issues', cid, []);
  const moved = at(localId).map(e => ({ ...e, cid: canonicalId }));
  if (moved.length && _saveCopy('report-issues', canonicalId, JSON.stringify(at(canonicalId).concat(moved))))
    ClassCopies.remove('report-issues', localId);
}
export function _moveCourseDataLocalToCanonical(localId: string, canonicalId: string) {
  // 1. Snapshot the user's edits from LS (preferred) or cache for each field.
  var userEdits: { [F in Exclude<keyof DataCache, 'courses' | 'config'>]?: DataCache[F][string] } = {};
  Object.keys(_DATA_KEYS).forEach(function (field) {
    var dataKey = _DATA_KEYS[field];
    if (!dataKey) return;
    var raw = ClassCopies.get(dataKey, localId);
    if (raw != null) {
      try {
        (userEdits as Record<string, unknown>)[field] = JSON.parse(raw);
      } catch (e) {
        /* skip un-parseable */
      }
      try {
        ClassCopies.remove(dataKey, localId);
      } catch (e) {
        /* ignore */
      }
    } else if (
      (_cache as CacheByField)[field] &&
      Object.prototype.hasOwnProperty.call((_cache as CacheByField)[field], localId)
    ) {
      (userEdits as Record<string, unknown>)[field] = (_cache as CacheByField)[field][localId];
    }
  });
  // 2. Clear cache for BOTH the local id (no longer valid) and the canonical
  //    id (so the next save's prev-snapshot lookup falls through to empty).
  //    courses and config are global, not keyed by course id: courses is
  //    COURSES itself, so clearing it here deleted the class just created.
  Object.keys(_cache).forEach(function (field) {
    if (field === 'courses' || field === 'config') return;
    var bucket = (_cache as CacheByField)[field];
    if (!bucket || typeof bucket !== 'object' || Array.isArray(bucket)) return;
    delete bucket[localId];
    delete bucket[canonicalId];
  });
  _forgetServerState(localId);
  _forgetServerState(canonicalId);
  // 3. Replay each entity that had user edits. Each save function diffs
  //    prev=empty (LS cleared above, cache cleared) vs. next=user-edits and
  //    dispatches a full insert through the canonical persist path.
  if (userEdits.students) {
    try {
      saveStudents(canonicalId, userEdits.students);
    } catch (e) {
      console.warn('Pending-cid replay saveStudents failed', e);
    }
  }
  if (userEdits.assessments) {
    try {
      saveAssessments(canonicalId, userEdits.assessments);
    } catch (e) {
      console.warn('Pending-cid replay saveAssessments failed', e);
    }
  }
  if (userEdits.scores) {
    try {
      saveScores(canonicalId, userEdits.scores);
    } catch (e) {
      console.warn('Pending-cid replay saveScores failed', e);
    }
  }
  if (userEdits.statuses) {
    try {
      saveAssignmentStatuses(canonicalId, userEdits.statuses);
    } catch (e) {
      console.warn('Pending-cid replay saveAssignmentStatuses failed', e);
    }
  }
  if (userEdits.categories && typeof saveCategories === 'function') {
    try {
      saveCategories(canonicalId, userEdits.categories);
    } catch (e) {
      console.warn('Pending-cid replay saveCategories failed', e);
    }
  }
  if (userEdits.modules) {
    try {
      saveModules(canonicalId, userEdits.modules);
    } catch (e) {
      console.warn('Pending-cid replay saveModules failed', e);
    }
  }
  if (userEdits.rubrics) {
    try {
      saveRubrics(canonicalId, userEdits.rubrics);
    } catch (e) {
      console.warn('Pending-cid replay saveRubrics failed', e);
    }
  }
  if (userEdits.learningMaps) {
    try {
      saveLearningMap(canonicalId, userEdits.learningMaps);
    } catch (e) {
      console.warn('Pending-cid replay saveLearningMap failed', e);
    }
  }
  // courseConfigs is captured (and cleared) by step 1 like every other keyed
  // field, so without a replay the policy blob written during the in-flight
  // window — the class wizard's calc method and decay weight — is dropped.
  if (userEdits.courseConfigs) {
    try {
      saveCourseConfig(canonicalId, userEdits.courseConfigs);
      // A class made on this device goes up with the Return Grades choice
      // it was made with (Duplicate Class copies the original's): the one
      // time the choice is sent that is not a click on it. Never the
      // switch: a new class's student page is off.
      if (Object.prototype.hasOwnProperty.call(userEdits.courseConfigs, 'return_grades') && _writesEnabled()) {
        saveReturnSettings(canonicalId, {
          return_grades: userEdits.courseConfigs.return_grades as
            import('../types/strict/L2-19').ReturnChoice | undefined,
        });
      }
    } catch (e) {
      console.warn('Pending-cid replay saveCourseConfig failed', e);
    }
  }
  if (userEdits.notes) {
    try {
      saveNotes(canonicalId, userEdits.notes);
    } catch (e) {
      console.warn('Pending-cid replay saveNotes failed', e);
    }
  }
  if (userEdits.customTags) {
    try {
      saveCustomTags(canonicalId, userEdits.customTags);
    } catch (e) {
      console.warn('Pending-cid replay saveCustomTags failed', e);
    }
  }
  // These have no bulk save: each is copied across, and what StudentRecordsSync.replay names is then sent one by one,
  // after the students and the map above.
  [
    'goals',
    'goalDates',
    'coreSelf',
    'reflections',
    'observations',
    'flags',
    'overrides',
    'termRatings',
    'reportConfig',
    'withdrawn',
    'gradeReturns',
  ].forEach(function (field) {
    if ((userEdits as CacheByField)[field] !== undefined && (_cache as CacheByField)[field]) {
      (_cache as CacheByField)[field][canonicalId] = (userEdits as CacheByField)[field];
      var dataKey = _DATA_KEYS[field];
      if (dataKey) _saveCopy(dataKey, canonicalId, JSON.stringify((userEdits as CacheByField)[field]));
    }
  });
  StudentRecordsSync.replay(canonicalId, userEdits as import('./student-records-sync.ts').ReplayHeld);
  // 4. gb-config's active-course pointer is keyed by course id as well. If it
  //    still holds the placeholder, move it across — otherwise it survives the
  //    re-key permanently and every later saveConfig re-sends a non-uuid to
  //    patch_teacher_preferences. This save also lets the server-side pointer
  //    catch up now that a canonical id exists.
  try {
    var cfg = getConfig();
    if (cfg && cfg.activeCourse === localId) {
      saveConfig(Object.assign({}, cfg, { activeCourse: canonicalId }));
    }
  } catch (e) {
    console.warn('Active-course pointer migration failed', e);
  }
}

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _migrateCourseDataLocalToCanonical: {
    get: () => _migrateCourseDataLocalToCanonical,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_migrateCourseDataLocalToCanonical = value),
    configurable: true,
  },
});
