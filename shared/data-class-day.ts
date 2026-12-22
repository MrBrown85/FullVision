// @ts-check
/* data-class-day.ts — Today's date in the class's time zone.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */

/* courseDayOf(cid, when): the calendar date of `when` (a Date or an ISO
 * timestamp) in the course's timezone, YYYY-MM-DD; '' for no valid time.
 * courseToday(cid) is the same for now.
 *
 * Returns the date in YYYY-MM-DD format, computed in the course's
 * timezone (not the browser's). This matters for reports: a Vancouver
 * teacher grading at 11 pm PST would see UTC midnight fall on the next
 * calendar day if we used `new Date().toISOString().slice(0, 10)`, so the
 * score would appear on reports under tomorrow's date.
 *
 * Courses store their timezone in course.timezone (column added with
 * T-UI-03 default 'America/Vancouver'). Callers pass the course id; we
 * look up the timezone, fall back to the course default, fall back again
 * to UTC. Intl.DateTimeFormat is used because it handles DST correctly. */
export function courseDayOf(cid: string | null | undefined, when: string | Date) {
  var at = when instanceof Date ? when : new Date(when);
  if (isNaN(at.getTime())) return '';
  var tz = 'America/Vancouver';
  try {
    var c = (typeof COURSES !== 'undefined' && cid && COURSES[cid]) || null;
    if (c && typeof c.timezone === 'string' && c.timezone) tz = c.timezone;
  } catch (e) {
    // COURSES not yet initialized — use the default.
  }
  try {
    // 'en-CA' produces YYYY-MM-DD directly when using numeric/2-digit parts.
    var parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(at);
    var y = '',
      m = '',
      d = '';
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.type === 'year') y = p.value;
      else if (p.type === 'month') m = p.value;
      else if (p.type === 'day') d = p.value;
    }
    if (y && m && d) return y + '-' + m + '-' + d;
  } catch (e) {
    // Fall through to UTC fallback.
  }
  return at.toISOString().slice(0, 10);
}

/* Today, in the course's timezone. */
export function courseToday(cid: string | null | undefined) {
  return courseDayOf(cid, new Date());
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  courseDayOf,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  courseToday: { get: () => courseToday, set: value => (courseToday = value), configurable: true },
});
