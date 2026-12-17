// @ts-check
/* The teacher's hand-set levels (section overrides) and the reason with each: getOverrides and saveOverrides, and the calculated level
   shown beside one after a class loads (_fillOverrideCalculated). Moved from shared/data.js on 2026-11-12 (S19 split, move only). */
import { ClassCopies } from './class-copies.ts';

/* get_class_bundle doesn't compute grades, including the "calculated" level
   shown beside a teacher override. Work it out here, as setting an override
   does (calc.js). */
export function _fillOverrideCalculated(cid: string) {
  var overrides = _cache.overrides[cid];
  if (!overrides || typeof getSectionProficiencyRaw !== 'function' || !COURSES[cid]) return;
  if (typeof clearProfCache === 'function') clearProfCache();
  var changed = false;
  Object.keys(overrides).forEach(function (sid) {
    Object.keys(overrides[sid] || {}).forEach(function (sectionId) {
      var o = overrides[sid][sectionId];
      if (!o || o.calculated != null) return;
      try {
        // As calc.js saves it (setSectionOverride): the printed figure.
        o.calculated = printedLevel(getSectionProficiencyRaw(cid, sid, sectionId));
        changed = true;
      } catch (e) {
        console.warn('Could not work out the calculated level for an override:', e);
      }
    });
  });
  if (changed) _persistLoadedField(cid, 'overrides', overrides);
}

export function getOverrides(cid: string) {
  if (_cache.overrides[cid] !== undefined) return _cache.overrides[cid];
  try {
    return JSON.parse(ClassCopies.get('overrides', cid) as string) || {};
  } catch (e) {
    console.warn('Overrides parse fallback:', e);
    return {};
  }
}
export function saveOverrides(cid: string, obj: Record<string, unknown>) {
  _saveCourseField('overrides', cid, obj);
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { _fillOverrideCalculated, saveOverrides });

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getOverrides: { get: () => getOverrides, set: value => (getOverrides = value), configurable: true },
});
