// @ts-check
/* calc-scale.js — a grade under a scale that is not saved.

   Class Settings' Points and Proficiency edits a draft until Save. To show
   what a draft would do (Check With a Student, which letters change, the
   question at Save, a copy into another class) the grades are worked out
   under that scale for one call, with the same formulas: calc.js reads the
   scale through _scaleOf, and this swaps what _scaleOf gives. Nothing is
   written: the saved scale is never touched. The caches the draft's grades
   fill are thrown away when the call ends and the ones from before put
   back, also when it throws, through calc.js's _swapProfCaches: no file
   but calc.js sets a cache. */

/** Run `fn` with the class's grades worked out under `scale` (a Points and
 * Proficiency scale: boundaries, percents, labels), and give back what it
 * returns. `fn` must finish at once, as withReturnedOnly's must. Calls can sit
 * inside each other, and inside readAsOfTerm.
 * @template T
 * @param {string} cid
 * @param {ReturnType<typeof import('../shared/data-courses-terms.js').getGradingScale>} scale
 * @param {() => T} fn
 * @returns {T}
 */
export function withGradingScale(cid, scale, fn) {
  var was = _scaleOverride;
  var result;
  _scaleOverride = { cid: cid, scale: scale };
  // Empty caches in for the draft scale's grades (calc.js's one cache swap), the saved ones back after.
  var cachesWere = _swapProfCaches();
  try {
    result = fn();
  } finally {
    _scaleOverride = was;
    _swapProfCaches(cachesWere);
  }
  if (result && typeof (/** @type {{ then?: unknown }} */ (result).then) === 'function') {
    throw new Error(
      'withGradingScale was given work that does not finish at once (it returned a promise). ' +
        'The rest of that work would use the saved scale. Work the grades out first, then wait.',
    );
  }
  return result;
}

// The bridge: the classic files read these as globals until each imports them.
window.withGradingScale = withGradingScale; // bridge until the classic files that read it import it
