/* names-and-dates.ts: a student's name as each place says it, a day as each place writes it, and a colour that is safe in a
   style. */
type Named = import('../types/strict/L0-02').L002NamedStudent;

/* Returns a safe CSS color value for inline-style interpolation, or a
 * neutral fallback if the input doesn't match one of the accepted shapes.
 *
 * This is defence-in-depth: color values reach the client via user-editable
 * fields (subject/section/module/course), and the server validates them
 * against a hex-format CHECK constraint. But if a bypass ever lands a bad
 * value in the cache (stale LocalStorage, a future non-picker UI, etc.),
 * wrapping interpolations with cssColor() prevents the bad value from
 * breaking out of the style context into DOM injection.
 *
 * Accepted: #rgb / #rgba / #rrggbb / #rrggbbaa hex, rgb()/rgba()/hsl()/hsla()
 * with numeric components only, and var(--token) custom-property refs.
 * Anything with ;, {, }, /*, newlines, url(, javascript:, etc. falls back
 * to var(--text-3). */
const _CSS_COLOR_RE =
  /^(?:#[0-9a-fA-F]{3,8}|rgb\(\s*\d{1,3}(?:\s*,\s*\d{1,3}){2}\s*\)|rgba\(\s*\d{1,3}(?:\s*,\s*\d{1,3}){2}\s*,\s*(?:0|1|0?\.\d+)\s*\)|hsl\(\s*\d{1,3}(?:\s*,\s*\d{1,3}%?){2}\s*\)|hsla\(\s*\d{1,3}(?:\s*,\s*\d{1,3}%?){2}\s*,\s*(?:0|1|0?\.\d+)\s*\)|var\(--[a-zA-Z0-9_-]+\))$/;

export function cssColor(c: unknown) {
  if (typeof c !== 'string' || c.length > 64) return 'var(--text-3)';
  return _CSS_COLOR_RE.test(c) ? c : 'var(--text-3)';
}

export function initials(st: string | Named | null | undefined) {
  if (!st) return '??';
  if (typeof st === 'string') {
    const p = (st || '').trim().split(/\s+/);
    if (p.length >= 2) return (p[0][0] + p[p.length - 1][0]).toUpperCase();
    return (p[0] || '?').slice(0, 2).toUpperCase();
  }
  // From the name shown on screen, so "Teddy Okafor" is TO.
  const f = (st.preferred || st.firstName || '').trim(),
    l = (st.lastName || '').trim();
  if (f && l) return (f[0] + l[0]).toUpperCase();
  return (f || l || '?').slice(0, 2).toUpperCase();
}

/* ── Student Display Helpers ───────────────────────────────── */
export function fullName(st: Named) {
  return ((st.firstName || '') + ' ' + (st.lastName || '')).trim();
}

/* The name shown on screen for a student, everywhere: the preferred name
   (the first name when there is none), then the last name ("Teddy Okafor"
   for Theodore Okafor). fullName stays the legal name for the roster's
   fields, sorting, import matching and exports. */
export function displayName(st: Named) {
  return displayNameWithLast(st) || fullName(st);
}

export function displayNameFirst(st: Named) {
  return st.preferred || st.firstName || st.lastName || '';
}

/* The name a teacher calls the student by, then the last name: "Cece Adeyemi".
   Keeps a preferred name ("Bobby Smith" for Robert Smith). */
export function displayNameWithLast(st: Named) {
  return ((st.preferred || st.firstName || '') + ' ' + (st.lastName || '')).trim();
}

/* The name printed on a report card or rubric: the preferred name (the
   first name when there is none), or the first name when `style` is
   'first', then always the last name. A preferred name that already ends
   in the last name keeps it once ("Bobby Smith"). */
export function printedStudentName(st: Named | null | undefined, style?: string) {
  st = st || {};
  const first = String((style === 'first' ? st.firstName || st.preferred : st.preferred || st.firstName) || '').trim();
  const last = String(st.lastName || '').trim();
  if (!last) return first || displayName(st);
  const lower = first.toLowerCase();
  if (lower === last.toLowerCase() || lower.slice(-(last.length + 1)) === ' ' + last.toLowerCase()) return first;
  return (first + ' ' + last).trim();
}

/* Parse a date-only 'YYYY-MM-DD' string as a local calendar date.
   new Date('YYYY-MM-DD') is read as UTC midnight, which lands on the
   previous day in Pacific time. Anything else goes to new Date as-is. */
export function parseLocalDate(v: string | number | Date) {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const p = v.split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  return new Date(v);
}

export function formatDate(ts: string | number | Date | null | undefined) {
  if (!ts) return '';
  return parseLocalDate(ts).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' });
}

/* Made once: making one takes the browser far longer than using it, and a class shows thousands of days. They take a
   day in UTC, so one made before the computer moved to another time zone is still right. */
const dayFormat = (year?: 'numeric') =>
  new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', ...(year && { year }), timeZone: 'UTC' });
const SHORT_DAY = dayFormat();
const SHORT_DAY_AND_YEAR = dayFormat('numeric');

/* Short date for gradebook column headers: "Apr 25" in the current school
   year, "Apr 25, 2025" otherwise. A school year runs August to July, the
   same boundary as reportingSchoolYear. `today` is for tests. */
export function formatShortDate(ts: string | number | Date | null | undefined, today?: string | number | Date) {
  if (!ts) return '';
  const d = parseLocalDate(ts);
  if (isNaN(d.getTime())) return '';
  const now = today ? parseLocalDate(today) : new Date();
  const schoolYear = (x: Date) => (x.getMonth() >= 7 ? x.getFullYear() : x.getFullYear() - 1);
  const format = schoolYear(d) === schoolYear(now) ? SHORT_DAY : SHORT_DAY_AND_YEAR;
  return format.format(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

export function getTodayStr() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
