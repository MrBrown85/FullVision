/**
 * What a teacher presses in Class Settings, as its screens carry it out (features/class-settings/web/: GradingTab,
 * usePercent, useTerms, DetailsTab, and Copy Grading Setup), with every question answered yes. The savers are the app's
 * own (data-api/), and so are the drafts they save from (features/class-settings/model/).
 *
 * For tests/stale-settings-revert.test.js and tests/helpers/settings-session.js, which also share `forgetPage`.
 */
import { noteChoice } from '../../data-api/changes.ts';
import { saveClassDetail } from '../../data-api/classDetails.ts';
import { copySetup } from '../../data-api/copySetup.ts';
import { saveGradingStyle, saveLevelOrder, saveSetup } from '../../data-api/gradingSetup.ts';
import { saveMap } from '../../data-api/mapChanges.ts';
import { readPercentSetup, savePercent } from '../../data-api/percentSetup.ts';
import { planTerms, saveTerms } from '../../data-api/saveTerms.ts';
import { todayFor } from '../../data-api/termDates.ts';
import { readTerms } from '../../data-api/classes.ts';
import { copyOf, planCopy } from '../../features/class-settings/model/copySetup.ts';
import {
  addCategory,
  canSavePercent,
  changeCategory,
  changeOf,
  editPercent,
  isPercentChanged,
  rebasePercent,
  setScale,
  setWhole,
} from '../../features/class-settings/model/percentDraft.ts';
import { presetScale } from '../../features/class-settings/model/scale.ts';
import { startTerms, startTermsWith, typeTerm } from '../../features/class-settings/model/termsDraft.ts';

/** Everything a page holds in memory goes, as on a reload or when the tab is closed. localStorage (the saved classes and
    the outbox) stays. */
export function forgetPage() {
  Object.keys(_cache).forEach(function (field) {
    _cache[field] = field === 'courses' || field === 'config' ? null : {};
  });
  COURSES = loadCourses();
  _classVersion = {};
  _classFresh = {};
  _refreshState = {};
  _loadError = {};
  _localWrites = {};
  _serverState = {};
  _dirtyMarked = {};
  _classLoads = {};
  _initPromise = null;
  _gradeReturnsLoadedFor = {};
  _studentSaveQueue = {};
  _assessmentSaveQueue = {};
  _categorySaveQueue = {};
  _learningMapSaveQueue = {};
  _learningMapIdRemap = {};
  _noteSaveQueue = {};
  _idRekeys = {};
  _pendingSyncs = 0;
  _pendingLocalCids.clear();
  _idmapRaw = null;
  _idmapCache = null;
  _echoNeedsReload = false;
  _classBundleMissing = false;
  _useSupabase = false;
  _supabaseDegraded = false;
  _teacherId = null;
  // The next write configures whichever copy of the outbox is current.
  _outboxConfigured = false;
  if (_loadRetryTimer) clearTimeout(_loadRetryTimer);
  _loadRetryTimer = null;
  clearProfCache();
  noteChoice(); // the answers data-api/ keeps until the data changes
}

/** One class's settings, open on the screen. Its drafts are of the class as it was when it was opened. */
export function openClassSettings(cid) {
  let percent;
  let terms;
  const from = () => ({ saved: readTerms(cid), today: todayFor(cid) });
  const reopenPercent = () => (percent = editPercent(cid));
  const reopenTerms = () => (terms = startTerms(from()));
  /** Save, under Course Percentage and Points and Proficiency. It can't be pressed with nothing changed. */
  async function savePercentTab() {
    if (!canSavePercent(percent)) return reopenPercent();
    await savePercent(cid, changeOf(percent));
    return reopenPercent();
  }
  async function saveTermsTab() {
    const { saved, notSaved, askAgain } = saveTerms(await planTerms(cid, terms.terms, []));
    if (saved[0] !== cid || notSaved.length || askAgain) throw new Error('the terms were not saved');
    reopenTerms();
  }
  const category = (at, to) => (percent = changeCategory(percent, percent.categories[at].id, to));
  const term = (at, field, typed) => (terms = typeTerm(terms, at, field, typed));
  reopenPercent();
  reopenTerms();

  return {
    method: method => saveSetup(cid, { method }),
    /** Decaying Average's slider, let go at this percent. */
    newer: percentOf => saveSetup(cid, { newer: percentOf }),
    recent: count => saveSetup(cid, { recent: count }),
    foldersAsOne: areOne => saveMap(cid, [{ kind: 'folders', areOne, only: null }]),
    coursesEqual: areCoursesEqual => saveSetup(cid, { areCoursesEqual }),
    style: style => saveGradingStyle(cid, style),
    levels: levels => saveLevelOrder(cid, levels),
    lateWork: typed => saveClassDetail(cid, 'lateWork', typed),
    name: typed => saveClassDetail(cid, 'name', typed),
    /** Edit, one of Points and Proficiency's presets ('bc' or 'reset'), Save. */
    scale(preset) {
      reopenPercent();
      percent = setScale(percent, presetScale(preset, percent.scale));
      return savePercentTab();
    },
    /** Edit, Show the % As, Save. */
    whole(isWhole) {
      reopenPercent();
      percent = setWhole(percent, isWhole);
      return savePercentTab();
    },
    category,
    addCategory: () => (percent = addCategory(percent)),
    saveCategories: savePercentTab,
    /** Whether the open categories have anything Save would send, over the class as it is now. */
    hasUnsavedPercent: () => isPercentChanged(rebasePercent(percent, readPercentSetup(cid)).draft),
    term,
    saveTerms: saveTermsTab,
    /** Two semesters, typed over, Save Terms. */
    semesters(rows) {
      terms = startTermsWith(startTerms(from()), 'semesters', from());
      rows.forEach(({ label, starts_on: starts, ends_on: ends }, at) => {
        term(at, 'name', label);
        term(at, 'starts', starts);
        term(at, 'ends', ends);
      });
      return saveTermsTab();
    },
    planCopy: (source, parts) => planCopy(source, cid, parts),
    /** Copy, in Copy Grading Setup, on what `planCopy` answered. */
    copy: plan => copySetup(copyOf(plan)),
  };
}
