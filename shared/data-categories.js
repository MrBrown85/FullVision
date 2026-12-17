// @ts-check
/* Categories: an assessment's category and its badge, getCategories and saveCategories, the save to the server (_persistCategoriesToCanonical),
   the category write guard and Class Settings' category draft. Moved from shared/data.js on 2026-11-12 (S19 split, move only). */
import { ClassCopies } from './class-copies.js';
import { _isUuid, _plainObject } from './data-utilities.js';
import { _listSaveHandedOver, _listSaveSettled, _runListSave } from './data-list-saves.js';
import { _saveCategoriesParams } from './data-rpc-wrappers.js';
import { _savedId } from './data-map-helpers.js';
import { isDibelsScored } from './constants.js';
/** @typedef {import('../types/strict/L5-29').CategoryLike} CategoryLike */
/** @typedef {import('../types/strict/L5-29').CategoryDraft} CategoryDraft */
/** @typedef {import('../types/strict/L5-29').CategoryGuard} CategoryGuard */
/** @typedef {import('../types/strict/L5-29').CategorySendOptions} CategorySendOptions */
/** @typedef {import('../types/strict/L5-29').CategorySaveParams} CategorySaveParams */
/** @typedef {import('../types/strict/L5-29').CategoryGuardAnswer} CategoryGuardAnswer */

/** @param {Partial<FvAssessment> | null | undefined} assessment */
export function _getAssessmentCategoryId(assessment) {
  return (assessment && (assessment.categoryId || assessment.category_id)) || null;
}

/** @param {Partial<FvAssessment> | null | undefined} assessment */
export function getAssessmentCategoryId(assessment) {
  return _getAssessmentCategoryId(assessment);
}

/* Whether an assessment's category badge shows: always when it has a
   category, and "No Category" only in a class that has categories, where
   it is something to fix. A class with none shows no badge at all. */
/**
 * @param {string} cid
 * @param {FvAssessment | null | undefined} assessment
 */
export function showsCategoryBadge(cid, assessment) {
  return !!_getAssessmentCategoryId(assessment) || (getCategories(cid) || []).length > 0;
}

/**
 * @param {string} cid
 * @param {FvAssessment | null | undefined} assessment
 */
export function getAssessmentCategoryName(cid, assessment) {
  var categoryId = _getAssessmentCategoryId(assessment);
  if (!categoryId) return 'No Category';
  var category = getCategoryById(cid, categoryId);
  return category && category.name ? category.name : 'Unknown Category';
}

/* A class with categories needs one on every scored assessment, as Teams
   does once categories are on (docs/DECISIONS.md, "A category on every
   assessment"). DIBELS work counts toward no grade, so it may have none. */
/**
 * @param {string} cid
 * @param {import('./constants.js').AssessmentFields | null | undefined} assessment
 */
export function categoryRequired(cid, assessment) {
  return (getCategories(cid) || []).length > 0 && !isDibelsScored(assessment);
}

// Work that should have a category and has none, or one that's gone.
/**
 * @param {string} cid
 * @param {FvAssessment | null | undefined} assessment
 */
export function assessmentNeedsCategory(cid, assessment) {
  return (
    !!assessment && categoryRequired(cid, assessment) && !getCategoryById(cid, _getAssessmentCategoryId(assessment))
  );
}

/** @type {Record<string, Promise<unknown>>} */
export var _categorySaveQueue = {};

/**
 * @param {CategoryLike | null | undefined} a
 * @param {CategoryLike} b
 * @param {number} idx
 */
export function _categoryChanged(a, b, idx) {
  return (
    !a ||
    (a.name || '') !== (b.name || '') ||
    Number(a.weight || 0) !== Number(b.weight || 0) ||
    categoryCalcMode(a) !== categoryCalcMode(b) ||
    Number(a.displayOrder ?? a.display_order ?? idx) !== Number(b.displayOrder ?? b.display_order ?? idx)
  );
}

/* Categories go up as one list (save_categories): weights must total 100,
   which a row-at-a-time save can't keep while weights change. */
/**
 * @param {string} cid
 * @param {CategoryLike[] | null | undefined} prev
 * @param {CategoryLike[]} arr
 * @param {{ from?: string, rest?: boolean } | undefined} [copy]
 */
export function _persistCategoriesToCanonical(cid, prev, arr, copy) {
  if (!window.v2 || !window.v2.saveCategories) return;
  // The list is in the outbox before this returns (shared/data-list-saves.js).
  var next = _runListSave(_categorySaveQueue, cid, function () {
    prev = _serverStateOr('categories', cid, prev);
    arr = (_cache.categories[cid] || arr || []).filter(Boolean);
    /** @type {Record<string, CategoryLike>} */
    var prevById = {};
    (prev || []).forEach(function (category) {
      if (category && category.id) prevById[category.id] = category;
    });
    var prevIds = (prev || [])
      .filter(Boolean)
      .map(function (category) {
        return category.id;
      })
      .join(',');
    var nextIds = arr
      .map(function (category) {
        return category.id;
      })
      .join(',');
    var changed =
      prevIds !== nextIds ||
      arr.some(function (category, idx) {
        return _categoryChanged(prevById[/** @type {string} */ (category.id)], category, idx);
      });
    if (!changed) return;
    var before = _cloneValue(prev);
    const turn = _listSaveHandedOver('categories', cid, arr);
    // One save creates every new row (ids come back in list order); a row whose create waits keeps its local id.
    /** @type {string | null} */
    var entryId = null;
    arr.forEach(function (category, idx) {
      if (
        _savedId('category', category.id) ||
        _resolveKnownId('category', /** @type {string} */ (category.id)) !== category.id
      )
        return;
      var rec = _registerPendingCreate(cid, 'category', category.id, 'save_categories', {
        entryId: entryId,
        index: idx,
      });
      if (rec && !entryId) entryId = rec.entryId;
    });
    // Kept with the queued save: the list it was made over. If it has to
    // wait, it is sent only over that list (_guardCategorySave).
    /** @type {CategoryGuard} */
    var guard = { expected: _categoryListKept(before) };
    if (_plainObject(copy))
      guard.copy = {
        from: String(/** @type {{ from?: string, rest?: boolean }} */ (copy).from || ''),
        rest: !!(/** @type {{ from?: string, rest?: boolean }} */ (copy).rest),
      };
    var version = _takeCategoriesVersion(cid);
    var options = { entryId: entryId || undefined, guard: guard, ifVersion: version };
    return window.v2.saveCategories(cid, arr, options).then(function (res) {
      // Rejected or refused: the server still has the old list; the next save sends it whole (_listSaveSettled).
      const failed = !!(res && res.error && !res.error.cancelled);
      if (failed) _setCategoriesVersion(cid, null); // not counted by the server: the class's next load brings it
      _listSaveSettled('categories', cid, turn, !failed, before, res && res.error ? undefined : arr);
      if (res && res.error) throw res.error;
      // Re-keys the rows and the assessments that point at them (already
      // done when the outbox reported success).
      if (entryId) _onCreateLanded(entryId, res && res.data);
      // The server holds this list now: a "not copied" line for the class
      // would no longer be true.
      _clearCategoriesNotCopied(cid);
    });
  });
  _categorySaveQueue[cid] = _trackPendingSync(
    next.catch(function (err) {
      console.warn('Category sync to canonical RPCs failed:', err);
    }),
  );
  return _categorySaveQueue[cid];
}

/**
 * @param {string} cid
 */
export function getCategories(cid) {
  if (_cache.categories[cid] !== undefined) return _cache.categories[cid];
  try {
    return JSON.parse(/** @type {string} */ (ClassCopies.get('categories', cid))) || [];
  } catch (e) {
    console.warn('Categories parse fallback:', e);
    return [];
  }
}
/* `options.copy`: { from, rest } when the list is Copy Grading Setup's,
   copied from the class named `from` (`rest`: other groups were copied
   too). If the save has to wait and is then not sent, the class says so
   when next opened (noteCategoriesNotCopied). */
/**
 * @param {string} cid
 * @param {CategoryLike[] | null | undefined} arr
 * @param {{ copy?: { from?: string, rest?: boolean } } | undefined} [options]
 */
export function saveCategories(cid, arr, options) {
  var prev = _loadPersistedCourseFieldSnapshot('categories', cid, (_cache.categories && _cache.categories[cid]) || []);
  // A row still named by the local id it was made with, after its create landed, takes its server id.
  var next = (arr || []).map(function (c) {
    var known = c && _resolveKnownId('category', /** @type {string} */ (c.id));
    return known && known !== c.id ? Object.assign({}, c, { id: known }) : c;
  });
  _saveCourseField('categories', cid, next);
  if (!_writesEnabled() || !_isUuid(cid)) return;
  _persistCategoriesToCanonical(cid, prev, next, options && options.copy);
}
/* The class manager writes categories itself (save_categories,
   reorder_categories) and hands the resulting rows here.
   Cache, localStorage and the server baseline take them without sending
   anything a second time. */
/* A category's Calculation (category.calc_mode): 'percent' averages each
   assessment's percent, 'points' (the default, and anything unset) pools
   points earned and possible. Takes a cache row (calcMode) or a server or
   Class Settings row (calc_mode). */
/** @param {CategoryLike | null | undefined} category */
export function categoryCalcMode(category) {
  var mode = category && (category.calcMode || category.calc_mode);
  return mode === 'percent' ? 'percent' : 'points';
}
/**
 * @param {string} cid
 * @param {unknown} rows
 */
export function adoptCategoriesFromServer(cid, rows) {
  _persistLoadedField(cid, 'categories', rows || []);
}
/* A list of categories as rows to compare: id, name, weight and
   Calculation, in the order a read returns them (display_order; rows that
   tie there, by id, so the order does not hang on how the server breaks a
   tie). Takes cache rows (displayOrder, calcMode) or server and Class
   Settings rows (display_order, calc_mode). */
/** @param {CategoryLike[] | null | undefined} rows */
export function _categoryRowsInOrder(rows) {
  var list = (rows || []).filter(Boolean).map(function (r, i) {
    var order = r.displayOrder != null ? r.displayOrder : r.display_order;
    return {
      id: r.id || null,
      name: String(r.name || '').trim(),
      weight: Number(r.weight) || 0,
      mode: categoryCalcMode(r),
      at: i,
      order: order != null && isFinite(Number(order)) ? Number(order) : i,
    };
  });
  list.sort(function (a, b) {
    if (a.order !== b.order) return a.order - b.order;
    if (a.id && b.id && a.id !== b.id) return a.id < b.id ? -1 : 1;
    return a.at - b.at;
  });
  return list;
}
/* Is the server's list the one wanted? A wanted row with no server id yet
   (a new row in a list this device sent) matches whatever id it was given. */
/**
 * @param {CategoryLike[] | null | undefined} serverRows
 * @param {CategoryLike[] | null | undefined} wanted
 */
export function _categoryListsMatch(serverRows, wanted) {
  var a = _categoryRowsInOrder(serverRows);
  var b = _categoryRowsInOrder(wanted);
  if (a.length !== b.length) return false;
  return b.every(function (w, i) {
    return (
      (!_isUuid(w.id) || w.id === a[i].id) && w.name === a[i].name && w.weight === a[i].weight && w.mode === a[i].mode
    );
  });
}
// A list as kept with a queued save: the least that _categoryListsMatch reads.
/** @param {CategoryLike[] | null | undefined} rows */
export function _categoryListKept(rows) {
  return (rows || []).filter(Boolean).map(function (r, i) {
    var order = r.displayOrder != null ? r.displayOrder : r.display_order;
    return {
      id: r.id || null,
      name: String(r.name || '').trim(),
      weight: Number(r.weight) || 0,
      displayOrder: order != null && isFinite(Number(order)) ? Number(order) : i,
      calcMode: categoryCalcMode(r),
    };
  });
}
/* The class's categories as the server holds them now, in cache shape and
   read order; null when they could not be read. Never throws. */
/** @param {string} cid */
export async function _readServerCategories(cid) {
  try {
    var res = await window.v2.listCategories(cid);
    if (!res || res.error || !Array.isArray(res.data)) return null;
    return res.data
      .map(function (r, i) {
        return {
          id: r.id,
          name: r.name || '',
          weight: Number(r.weight) || 0,
          displayOrder: r.display_order != null ? Number(r.display_order) : i,
          calcMode: categoryCalcMode(r),
        };
      })
      .map(function (r, i) {
        return { r: r, i: i };
      })
      .sort(function (a, b) {
        return a.r.displayOrder - b.r.displayOrder || a.i - b.i;
      })
      .map(function (x) {
        return x.r;
      });
  } catch (e) {
    console.warn('The categories could not be read:', e);
    return null;
  }
}

export var OLD_CATEGORY_SAVE_NOT_SENT = 'An older category save that could not be checked was not sent';
export var WAITED_CATEGORY_SAVE_NOT_SENT = 'A category save that waited was not sent: the list had changed';
export var STALE_CATEGORY_SAVE_NOT_SENT = 'A category save was refused: the list had changed on another device';
/* A save_categories the outbox is about to send. Null to send it as it is;
   else a promise of { answer }: what the outbox hears instead.

   A list made over a version (p_if_version, from the class's last load) is
   checked by the server in the same transaction as the save: a list that
   changed on another device since is refused (PT409) and nothing is
   changed. Then this device takes the server's list, what was sent is kept
   beside it for the teacher to copy from (the draft's `typed`), and the
   save is never sent again (_discardWrite: the sync dot, nothing else).

   A list with no version (the class has not been loaded since the server
   learned versions, or an older build queued it) is never sent blind. The
   server's list is read first:
   - it is already this list: there is nothing to send;
   - it is the list this save was made over (kept with the entry as its
     guard): send;
   - anything else: never sent. That is also every save an older build
     left waiting with no guard: it goes only when the server already
     holds its list. */
/**
 * @param {CategorySaveParams} params
 * @param {CategorySendOptions} options
 * @returns {Promise<CategoryGuardAnswer | null> | null}
 */
export function _guardCategorySave(params, options) {
  if (!options.viaOutbox || !params || !_isUuid(params.p_course_id)) return null;
  if (options.versionAsked) return null; // _sendVersionedCategories' own call
  if (params.p_if_version != null) return _sendVersionedCategories(params, options);
  var guard = options.guard;
  var cid = /** @type {string} */ (params.p_course_id);
  return (async function () {
    var rows = await _readServerCategories(cid);
    if (!rows) {
      return { answer: { data: null, error: { message: 'network: the categories could not be read' } } };
    }
    var mine = (Array.isArray(params.p_categories) ? params.p_categories : []).map(function (c, i) {
      return Object.assign({}, c, { display_order: i });
    });
    if (_categoryListsMatch(rows, mine)) {
      return {
        answer: {
          data: rows.map(function (r) {
            return r.id;
          }),
          error: null,
        },
      };
    }
    if (guard && Array.isArray(guard.expected) && _categoryListsMatch(rows, guard.expected)) return null;
    var what = guard ? WAITED_CATEGORY_SAVE_NOT_SENT : OLD_CATEGORY_SAVE_NOT_SENT;
    return { answer: _categorySaveRefused(cid, rows, guard, what) };
  })();
}
/* The save is not to be sent, or the server refused it: this device takes
   the server's list. Copy Grading Setup's list: its message said "copied",
   so the class says it was not, above its categories, when next opened. */
/**
 * @param {string} cid
 * @param {CategoryLike[]} rows
 * @param {CategoryGuard | undefined} guard
 * @param {string} what
 */
function _categorySaveRefused(cid, rows, guard, what) {
  adoptCategoriesFromServer(cid, rows);
  _setCategoriesVersion(cid, null); // the class's next load brings it
  if (guard && _plainObject(guard.copy)) {
    noteCategoriesNotCopied(cid, {
      why: 'changed',
      from: /** @type {{ from: string, rest: boolean }} */ (guard.copy).from,
      rest: /** @type {{ from: string, rest: boolean }} */ (guard.copy).rest,
    });
  }
  return _discardWrite(cid, what);
}
/**
 * @param {CategorySaveParams} params
 * @param {CategorySendOptions} options
 * @returns {Promise<CategoryGuardAnswer | null>}
 */
async function _sendVersionedCategories(params, options) {
  var cid = /** @type {string} */ (params.p_course_id);
  var asked = Object.assign({}, options, { versionAsked: true });
  var res = await _callRpcWithAuthGuard('save_categories', params, asked);
  var code = res && res.error && res.error.code;
  if (code === 'PGRST202') {
    // The server takes no version (the migration is not there, or was taken back): as a list with none.
    delete params.p_if_version;
    delete params.p_idempotency_key;
    var checked = await _guardCategorySave(params, options);
    return checked || { answer: await _callRpcWithAuthGuard('save_categories', params, asked) };
  }
  if (code !== 'PT409') return { answer: res };
  var rows = await _readServerCategories(cid);
  if (!rows) return { answer: { data: null, error: { message: 'network: the categories could not be read' } } };
  var guard = options.guard;
  if (!(guard && _plainObject(guard.copy))) {
    var typed = (Array.isArray(params.p_categories) ? params.p_categories : []).map(function (c, i) {
      return {
        id: null,
        name: c.name || '',
        weight: Number(c.weight) || 0,
        display_order: i,
        calc_mode: categoryCalcMode(c),
      };
    });
    saveCategoryDraft(cid, Object.assign({}, getCategoryDraft(cid), { typed: typed }));
  }
  return { answer: _categorySaveRefused(cid, rows, guard, STALE_CATEGORY_SAVE_NOT_SENT) };
}

/* The class's categories_version as this device counts it: the number its
   last load brought, plus one for each list this device has saved since.
   Null when not known (the server has none, or a save of this device's was
   refused): the next list goes with no version. Kept with the draft, so
   every tab reads the one count. */
/** @param {string} cid */
export function _categoriesVersion(cid) {
  var draft = getCategoryDraft(cid);
  return draft && Number.isInteger(draft.version) && draft.version >= 0 ? draft.version : null;
}
/* The version a list is made over; the server refuses it if the class's list has changed since (PT409). This device then counts it. */
/** @param {string} cid */
function _takeCategoriesVersion(cid) {
  var version = _categoriesVersion(cid);
  if (version != null) _setCategoriesVersion(cid, version + 1);
  return version;
}
/**
 * @param {string} cid
 * @param {number | null} version
 */
export function _setCategoriesVersion(cid, version) {
  if (_categoriesVersion(cid) === version) return;
  saveCategoryDraft(cid, Object.assign({}, getCategoryDraft(cid), { version: version }));
}
/* A class load has put the server's categories in the cache (or left this
   device's, edited since the load began): the version follows the list. */
/**
 * @param {string} cid
 * @param {{ categories_version?: number | null } | null | undefined} course
 */
export function _categoriesVersionLoaded(cid, course) {
  if (!cid || !course || _refreshMustSkip(cid, 'categories')) return;
  var version = Number(course.categories_version);
  _setCategoriesVersion(cid, course.categories_version != null && Number.isInteger(version) ? version : null);
}

/* What Class Settings keeps on this device for a class's categories when a
   save was not made (gb-category-draft-<cid>), so nothing the teacher typed
   is lost with the tab:
     typed          what the teacher had saved when the list turned out to
                    have changed on another device: shown beside the
                    current list to copy from
     note           { why, from, rest }: Copy Grading Setup left this
                    class's categories alone, and why
     version        the class's categories_version as this device counts it
                    (_categoriesVersion); kept until set again
     rows, opened, tried   what a build from before 2026-12-16 kept for a
                    save that needed a connection: still read, never written
   Not class data: never sent, not in a backup, gone with the class. */
/** @param {string} cid */
export function getCategoryDraft(cid) {
  var draft = cid ? _safeParseLS('gb-category-draft-' + cid, null) : null;
  return _plainObject(draft) ? draft : null;
}
/**
 * @param {string} cid
 * @param {CategoryDraft | null | undefined} draft
 */
export function saveCategoryDraft(cid, draft) {
  if (!cid) return;
  /** @type {CategoryDraft} */
  var keep = {};
  var held = getCategoryDraft(cid);
  var version =
    _plainObject(draft) && 'version' in /** @type {CategoryDraft} */ (draft)
      ? /** @type {CategoryDraft} */ (draft).version
      : held && held.version;
  if (Number.isInteger(version)) keep.version = version;
  if (_plainObject(draft)) {
    /** @type {('rows' | 'opened' | 'typed' | 'tried')[]} */ (['rows', 'opened', 'typed', 'tried']).forEach(
      function (k) {
        if (Array.isArray(/** @type {CategoryDraft} */ (draft)[k])) keep[k] = /** @type {CategoryDraft} */ (draft)[k];
      },
    );
    if (_plainObject(/** @type {CategoryDraft} */ (draft).note)) keep.note = /** @type {CategoryDraft} */ (draft).note;
  }
  try {
    if (Object.keys(keep).length) _safeLSSet('gb-category-draft-' + cid, JSON.stringify(keep));
    else localStorage.removeItem('gb-category-draft-' + cid);
  } catch (e) {
    /* storage full or closed: the form still holds it while it is open */
  }
}
/* Copy Grading Setup did not copy this class's categories: say so when the
   class is next opened in Class Settings. */
/* A list of categories reached the server for this class: the note above
   says nothing true any more. */
/** @param {string} cid */
export function _clearCategoriesNotCopied(cid) {
  var draft = getCategoryDraft(cid);
  if (!draft || !draft.note) return;
  delete draft.note;
  saveCategoryDraft(cid, draft);
}
/**
 * @param {string} cid
 * @param {{ why?: string, from?: string, rest?: boolean } | null | undefined} note
 */
export function noteCategoriesNotCopied(cid, note) {
  var draft = getCategoryDraft(cid) || {};
  draft.note = {
    why: note && note.why === 'changed' ? 'changed' : 'offline',
    from: (note && note.from) || '',
    rest: !!(note && note.rest),
  };
  saveCategoryDraft(cid, draft);
}
/**
 * @param {string} cid
 * @param {string | null | undefined} categoryId
 */
export function getCategoryById(cid, categoryId) {
  if (!categoryId) return null;
  return (
    getCategories(cid).find(function (/** @type {FvCategory} */ c) {
      return c.id === categoryId;
    }) || null
  );
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _getAssessmentCategoryId,
  getAssessmentCategoryId,
  showsCategoryBadge,
  getAssessmentCategoryName,
  categoryRequired,
  assessmentNeedsCategory,
  saveCategories,
  adoptCategoriesFromServer,
  _categoryListsMatch,
  _setCategoriesVersion,
  _categoriesVersionLoaded,
  _guardCategorySave,
  saveCategoryDraft,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _categorySaveQueue: { get: () => _categorySaveQueue, set: value => (_categorySaveQueue = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getCategories: { get: () => getCategories, set: value => (getCategories = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  categoryCalcMode: { get: () => categoryCalcMode, set: value => (categoryCalcMode = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getCategoryDraft: { get: () => getCategoryDraft, set: value => (getCategoryDraft = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getCategoryById: { get: () => getCategoryById, set: value => (getCategoryById = value), configurable: true },
});
