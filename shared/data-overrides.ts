// @ts-check
/* The teacher's hand-set levels (section overrides) and the reason with each: getOverrides and saveOverrides. The calculated level
   shown beside one is filled in by shared/data-grades.ts. Moved from shared/data.js on 2026-11-12 (S19 split, move only). */
import { ClassCopies } from './class-copies.ts';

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
Object.assign(window, { saveOverrides });

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getOverrides: { get: () => getOverrides, set: value => (getOverrides = value), configurable: true },
});
