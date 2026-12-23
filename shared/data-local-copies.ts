// @ts-check
/* data-local-copies.ts — Reading and writing the copies kept on the device.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { _copyKeySaved, _copyKeyUnsaved, _unsentCourseChangesByClass } from './data-class-bundle.ts';
import { _noCopyToOpen } from './class-state.ts';
import { bumpGradeData } from './calc.ts';
import { tellData } from './data-heard.ts';
import { _evictOldestSavedCopy } from './saved-copy-cleanup.ts';
import { _builtInLearningMap } from './data-map-helpers.ts';
import { _plainObject } from './data-utilities.ts';
import { _gradeScoresLoaded, _savedScoresAreMine } from './data-server-rows.ts';
import { _heldScores, _holdScores } from './data-write-scores.ts';
import { ClassCopies } from './class-copies.ts';
import { migrateStudent } from './data-shape-upgrades.ts';
import {
  _DATA_KEYS,
  _GRADE_FIELDS,
  _GRADE_PARTS,
  _markLocalWrite,
  _saveProblemChanged,
  _storageFullKeys,
} from './data-state.ts';
import { _SERVER_STATE_FIELDS, _cloneValue, _keepText, _rememberServerState } from './data-server-baseline.ts';
import { _noteRubricsSet } from './data-lookups.ts';

/* Fill a course field from this device's saved copy, or a default, without
   writing localStorage or the server baseline. */
export function _keepOrDefaultField(cid: string, field: string, fallback: unknown) {
  if ((_cache as CacheByField)[field][cid] !== undefined) return;
  var key = _DATA_KEYS[field];
  (_cache as CacheByField)[field][cid] = key ? _readCopy(key, cid, fallback) : fallback;
  if (field === 'courseConfigs') _noteSettingsRead(cid);
}

/* The class's settings as this page read them from this device's storage:
   { of: the cached object, copy: a clone of it then }. saveCourseConfig
   sends what differs from the copy the page started from, and until the
   class has loaded from the server (no connection, or sync paused) that is
   this one. Not the storage as it is at the time of the save: another tab
   writes its own changes there, and this page's older values would look
   like changes. Good only while the cache still holds that same object. */
export var _settingsRead: Record<string, { of: Record<string, unknown>; copy: Record<string, unknown> }> = {}; // cid → { of, copy }
export function _noteSettingsRead(cid: string) {
  var value = _cache.courseConfigs[cid];
  if (_plainObject(value)) _settingsRead[cid] = { of: value, copy: _cloneValue(value) };
  else delete _settingsRead[cid];
}

export function _persistLoadedField(cid: string, field: string, value: unknown) {
  if (_refreshMustSkip(cid, field)) return;
  if (_GRADE_FIELDS.has(field)) bumpGradeData();
  (_cache as CacheByField)[field][cid] = value;
  tellData('data');
  if (field === 'scores') _gradeScoresLoaded(cid); // Draft and Returned: the rows are from before this load
  if (field === 'rubrics') _noteRubricsSet(cid);
  var key = _DATA_KEYS[field];
  if (key) {
    // Unchanged data isn't rewritten, so a reload that changed nothing
    // doesn't look like an edit to other tabs or cost a quota write.
    var json = JSON.stringify(value);
    var same = false;
    try {
      same = ClassCopies.get(key, cid) === json;
    } catch (e) {
      same = false;
    }
    if (!same) _saveCopy(key, cid, json, cid === getActiveCourse() ? 'copy' : 'background');
    else _keepText(ClassCopies.key(key, cid), json);
  }
  if (_SERVER_STATE_FIELDS[field]) _rememberServerState(field, cid, value);
}

export function _loadCourseFromLS(cid: string) {
  if (_noCopyToOpen(cid)) return; // kept in the cache with no usable copy: not drawn (data-class-bundle.js)
  bumpGradeData();
  _cache.students[cid] = _readCopy('students', cid, []).map(migrateStudent);
  // A copy saved before every save made its snake_case fields agree.
  _cache.assessments[cid] = _assessmentFieldsAgree(_readCopy('assessments', cid, [])) as FvAssessment[];
  _cache.scores[cid] = _readCopy('scores', cid, {}, true);
  _cache.overrides[cid] = _readCopy('overrides', cid, {});
  _cache.notes[cid] = _readCopy('notes', cid, {});
  _cache.flags[cid] = _readCopy('flags', cid, {});
  _cache.goals[cid] = _readCopy('goals', cid, {});
  _cache.reflections[cid] = _readCopy('reflections', cid, {});
  _cache.statuses[cid] = _readCopy('statuses', cid, {}, true);
  _cache.observations[cid] = _readCopy('quick-obs', cid, {});
  _cache.termRatings[cid] = _readCopy('term-ratings', cid, {});
  _cache.customTags[cid] = _readCopy('custom-tags', cid, []);
  _cache.courseConfigs[cid] = _readCopy('courseconfig', cid, {});
  _noteSettingsRead(cid);
  _cache.reportConfig[cid] = _readCopy('report-config', cid, null);
  _cache.studentProfileSummaries[cid] = _readCopy('student-profile-summaries', cid, {});
  _cache.withdrawn[cid] = _readCopy('withdrawn', cid, []);
  _cache.rubrics[cid] = _readCopy('rubrics', cid, []);
  _noteRubricsSet(cid);
  _cache.rubricChecks[cid] = _readCopy('rubric-checks', cid, {});
  _cache.rubricPrints[cid] = _readCopy('rubric-prints', cid, {});
  delete _cache.gradeReturns[cid]; // read again when asked for (getGradeReturns)
  delete _cache.gradeReturnsNone[cid];
  delete _serverStudentPage[cid]; // and the server's word on its student page (_serverSaysStudentPage)

  // Learning map: check localStorage first, then fall back to LEARNING_MAP constant
  const lmRaw = _readCopy('learningmap', cid, null);
  if (lmRaw && lmRaw._customized) {
    _cache.learningMaps[cid] = lmRaw;
  } else {
    _cache.learningMaps[cid] = _builtInLearningMap(cid);
  }

  // Modules: try new key, fall back to legacy 'gb-units-' key
  let modData = _readCopy('modules', cid, null);
  if (!modData) {
    modData = _readCopy('units', cid, null);
    if (modData) {
      _saveCopy('modules', cid, JSON.stringify(modData));
      ClassCopies.remove('units', cid);
    }
  }
  _cache.modules[cid] = modData || [];
}

// keep: the text read is this tab's own copy (_keepText). read: how, for a saved copy.
export function _safeParseLS<F>(key: string, fallback: F, keep?: boolean | undefined, read?: () => string | null) {
  try {
    const raw = read ? read() : localStorage.getItem(key);
    if (keep) _keepText(key, raw);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch (e) {
    if (keep) _keepText(key, null);
    console.warn('LS read fallback:', e);
    return fallback;
  }
}

/* kind 'copy' (the open class) or 'background' (preloadClasses): what the server sent, so failing loses nothing and
   leaves the sync dot alone; the phone said it lost changes at sign-in once classes outgrew 5 MB (Nov 25, 2026). */
/**
 *@param [write] how, for a saved copy
 */
export function _safeLSSet(key: string, value: string, kind?: string | undefined, write?: () => void) {
  function save() {
    if (write) write();
    else localStorage.setItem(key, value);
    _storageSaved(key);
    if (key === 'gb-config') tellData('data'); // the teacher's own choices are saved from several places
    _keepText(key, value);
    return true;
  }
  try {
    return save();
  } catch (e) {
    var keyClass = /^gb-/.test(key) && key.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
    var full = (e as Error).name === 'QuotaExceededError';
    if (full && kind === 'background') _preloadFull = true;
    else if (full && /^gb-/.test(key) && _evictOldestSavedCopy(keyClass ? keyClass[1] : null)) {
      try {
        return save();
      } catch (retryError) {
        e = retryError;
      }
    }
    console.warn('localStorage write failed (' + key + '):', e);
    if (key.indexOf('gb-scores-') === 0) _scoresApart[key] = true;
    _copyKeyUnsaved(key);
    // Every other quota failure counts until that key saves again (getSaveProblem, the sync dot).
    if (full && !kind && !_storageFullKeys.has(key) && ClassCopies.turnsDotRed(key)) {
      _storageFullKeys.add(key);
      _saveProblemChanged();
    }
    return false;
  }
}

/**
 * A saved copy (shared/class-copies.js), read as above.
 *
 */
export function _readCopy<F>(part: string, cid: string | null, fallback: F, keep?: boolean) {
  return _safeParseLS(ClassCopies.key(part, cid), fallback, keep, () => ClassCopies.get(part, cid));
}
/** And saved as above. `onlyStudent` when nothing but that student's own marks changed (bumpGradeData). */
export function _saveCopy(part: string, cid: string | null, text: string, kind?: string, onlyStudent?: string) {
  if (_GRADE_PARTS.has(part)) bumpGradeData(onlyStudent);
  tellData('data', onlyStudent);
  if (_heldScores && part === 'scores') return _heldScores.texts.push(text) > 0;
  return _safeLSSet(ClassCopies.key(part, cid), text, kind, () => ClassCopies.set(part, cid, text));
}

/* Saves a class's scores once for all that `write` changes, then sends each change (_upsertScoreOne). With no room for the
   last text, which has them all, each is saved in turn as without this, so a full disk keeps what it always kept. */
export function _saveScoresOnce(cid: string, write: () => boolean): boolean {
  if (_heldScores || !_savedScoresAreMine(cid)) return write();
  const { texts, sends } = _holdScores({ texts: [] as string[], sends: [] as (() => boolean)[] })!;
  let saved = false;
  try {
    saved = write();
  } finally {
    _holdScores(null);
    try {
      texts.slice(-1).forEach(text => {
        ClassCopies.set('scores', cid, text);
        _storageSaved(ClassCopies.key('scores', cid));
        _keepText(ClassCopies.key('scores', cid), text);
      });
    } catch (e) {
      saved = texts.map(text => _saveCopy('scores', cid, text)).every(Boolean) && saved;
    }
    saved = sends.map(send => send()).every(Boolean) && saved;
  }
  return saved;
}

export function _storageSaved(key: string) {
  _copyKeySaved(key);
  if (_storageFullKeys.delete(key)) _saveProblemChanged();
}

export function _loadCoursesFromLS(isSignedIn?: boolean) {
  try {
    const stored = JSON.parse(ClassCopies.get('courses') as string);
    if (stored && Object.keys(stored).length > 0) return stored;
  } catch (e) {
    console.warn('Courses parse error:', e);
  }
  // Demo Mode's class is in shared/seed-data.js, which the apps always hold:
  // for a signed-in teacher nothing stored means no classes.
  return !isSignedIn && typeof DEFAULT_COURSES !== 'undefined' ? structuredClone(DEFAULT_COURSES) : {};
}

// learning-map helpers (part) is in shared/data-map-helpers.js.

/* Helper: write to cache + sync */
export function _saveCourseField(field: string, cid: string, value: unknown, onlyStudent?: string) {
  (_cache as CacheByField)[field][cid] = value;
  if (_GRADE_FIELDS.has(field)) bumpGradeData(onlyStudent);
  if (field === 'rubrics') _noteRubricsSet(cid);
  delete _returnedSets[cid]; // Draft and Returned: the returned set is built again
  _markLocalWrite(field, cid, onlyStudent);
  // Persist to localStorage (primary store in v2; remote writes happen through
  // the dispatcher functions at each save site, not via this field-save path).
  var dataKey = _DATA_KEYS[field];
  var lsOk = true;
  if (dataKey) lsOk = _saveCopy(dataKey, cid, JSON.stringify(value), undefined, onlyStudent);
  _broadcastChange(cid, field);
  return lsOk;
}

export function _loadPersistedCourseFieldSnapshot(field: string, cid: string, fallbackValue: unknown) {
  var dataKey = _DATA_KEYS[field];
  if (dataKey) {
    try {
      var raw = ClassCopies.get(dataKey, cid);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      /* fall through to clone fallback */
    }
  }
  try {
    return structuredClone(fallbackValue);
  } catch (e) {
    if (Array.isArray(fallbackValue)) {
      return fallbackValue.map(function (item) {
        return item && typeof item === 'object' ? Object.assign({}, item) : item;
      });
    }
    return Object.assign({}, fallbackValue || {});
  }
}

/* Convert v2 list_teacher_courses() response → COURSES blob shape.
   v2 row:       { id, name, grade_level, description, color, is_archived,
                   display_order, grading_system, calc_method, decay_weight,
                   timezone, late_work_policy, created_at, updated_at }
   App shape:    { [id]: { id, name, gradeLevel, description, color, archived,
                           displayOrder, gradingSystem, calcMethod, decayWeight,
                           timezone, lateWorkPolicy } }
   Policy fields (gradingSystem/calcMethod/decayWeight/lateWorkPolicy/timezone)
   are populated here; legacy get_course_policy() is retired in v2.
   curriculumTags (the BC Curriculum Link, e.g. ['HIST12']) is the server's
   curriculum_tags (migrations/20261102_course_curriculum_tags.sql). Null
   there means the link was never saved on the server, so a link this device
   kept from before (`prev`) stays, and _sendUpCurriculumTags saves it. */
export function _canonicalCoursesToBlob(
  rows: Partial<NonNullable<RpcResult<'list_teacher_courses'>['data']>[number]>[],
  prev: Record<string, FvCourse> | null | undefined,
) {
  var out: Record<string, FvCourse> = {};
  var unsent = _unsentCourseChangesByClass();
  (rows || []).forEach(function (r) {
    if (!r || !r.id) return;
    var mine = (
      prev && prev[r.id] && Array.isArray(prev[r.id]!.curriculumTags) ? prev[r.id]!.curriculumTags : []
    ) as string[];
    // A change made on this device and not yet sent (a name or grading
    // style changed offline) stays: the server's row is from before it.
    r = Object.assign({}, r, unsent[r.id]);
    out[r.id as string] = {
      id: r.id as string,
      name: r.name || 'Untitled Class',
      description: r.description || '',
      gradeLevel: r.grade_level || '',
      color: r.color || '',
      archived: !!r.is_archived,
      displayOrder: r.display_order != null ? r.display_order : 0,
      gradingSystem: (r.grading_system || null) as string, // null when the server has none yet
      calcMethod: r.calc_method || null,
      decayWeight: r.decay_weight,
      timezone: r.timezone || null,
      lateWorkPolicy: r.late_work_policy || null,
      block: r.block || '',
      curriculumTags: Array.isArray(r.curriculum_tags) ? r.curriculum_tags.slice() : mine.slice(),
    };
  });
  // A class made here that waits to be sent is not in the server's list yet: it stays.
  Object.keys(prev || {}).forEach(function (cid) {
    if (_pendingCreateFor('course', cid)) out[cid] = prev![cid];
  });
  return out;
}

// learning-map helpers (part) is in shared/data-map-helpers.js.

export function _coursesBeforeBoot() {
  if (_cache.courses && Object.keys(_cache.courses).length) return _cache.courses;
  try {
    return JSON.parse(ClassCopies.get('courses') || '{}') || {};
  } catch (e) {
    return {};
  }
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _settingsRead,
  _persistLoadedField,
  _loadCourseFromLS,
  _readCopy,
  _saveCopy,
  _loadCoursesFromLS,
  _saveCourseField,
  _loadPersistedCourseFieldSnapshot,
  _canonicalCoursesToBlob,
  _coursesBeforeBoot,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _safeParseLS: { get: () => _safeParseLS, set: value => (_safeParseLS = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _safeLSSet: { get: () => _safeLSSet, set: value => (_safeLSSet = value), configurable: true },
});
