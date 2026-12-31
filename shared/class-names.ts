/* class-names.ts: a class's block and name, as each menu says them, and the order menus list classes in. */

/* ── Blocks ─────────────────────────────────────────────────────
   A class can name its block: one of a school's lettered blocks ("A"–"E"),
   an X block, or a short label for anything else ("Lunch club"). Two
   sections of one course then read differently in every class picker.
   Stored on the course row (migrations/20261020_course_block.sql). */
const COURSE_BLOCK_MAX = 24;

/** Trimmed block text, letters/digits of one or two characters upper-cased.
 **/
export function normalizeCourseBlock(value: unknown): string {
  const b = String(value == null ? '' : value)
    .trim()
    .slice(0, COURSE_BLOCK_MAX);
  return /^[a-z0-9]{1,2}$/i.test(b) ? b.toUpperCase() : b;
}

/** "Block A" for a short code, the text itself for a longer label, '' for none.
 **/
export function courseBlockLabel(course: B20BlockCourse | null | undefined): string {
  const b = normalizeCourseBlock(course && course.block);
  if (!b) return '';
  return /^[A-Z0-9]{1,2}$/.test(b) ? 'Block ' + b : b;
}

/** The class as menus show it: "Block A · Philosophy 12". The name alone when
 * there is no block or the name already says it.
 **/
export function courseDisplayName(course: B20BlockCourse | null | undefined): string {
  const name = (course && course.name) || '';
  const label = courseBlockLabel(course);
  if (!label || name.toLowerCase().indexOf(label.toLowerCase()) >= 0) return name;
  return label + ' \u00B7 ' + name;
}

/** The class as the class pickers show it: "A · Philosophy 12", the block
 * code alone since the menu is a list of blocks. A longer label, or a name
 * that already says its block, reads as courseDisplayName does.
 **/
export function coursePickerName(course: B20BlockCourse | null | undefined): string {
  const b = normalizeCourseBlock(course && course.block);
  if (!/^[A-Z0-9]{1,2}$/.test(b)) return courseDisplayName(course);
  const name = (course && course.name) || '';
  if (name.toLowerCase().indexOf(courseBlockLabel(course).toLowerCase()) >= 0) return name;
  return b + ' \u00B7 ' + name;
}

/** Sort key: lettered and numbered blocks in order, then labels, then none.
 **/
function _courseBlockRank(course: B20BlockCourse | null | undefined): string {
  const b = normalizeCourseBlock(course && course.block);
  if (!b) return '3';
  if (/^[A-Z0-9]{1,2}$/.test(b)) return '1' + (b.length === 1 ? ' ' + b : b);
  return '2' + b.toLowerCase();
}

/** Classes in block order; classes without a block keep their own order after.
 **/
export function sortCoursesByBlock<T extends B20BlockCourse | null | undefined = B20BlockCourse>(
  courses: T[] | null | undefined,
): T[] {
  return (courses || [])
    .map(function (c, i) {
      return { c: c, i: i, k: _courseBlockRank(c) };
    })
    .sort(function (a, b) {
      return a.k < b.k ? -1 : a.k > b.k ? 1 : a.i - b.i;
    })
    .map(function (x) {
      return x.c;
    });
}
