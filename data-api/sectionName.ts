// Which classes are sections of one course, told by their names, and what tells one section from another.
const plain = (name: string): string => name.toLowerCase().replaceAll(/\s+/g, ' ').trim();

/** "English 9 - Block A", "English 9 (B)" and "English 9 B" are the same course. The 9 is its grade, not its section. */
const courseKey = (name: string): string =>
  plain(name)
    .replaceAll(/\(.*?\)/g, ' ')
    .replaceAll(/\b(?:block|blk|section|sec|period|per)\b\s*[a-z0-9]*/g, ' ')
    .replaceAll(/[-–—:|/]/g, ' ')
    .replaceAll(/\s+/g, ' ')
    .trim()
    .replace(/\s+[a-z]$/, '')
    .trim();

/** Whether two names are of the same course: "English 9 - Block A" and "English 9 (B)". */
export function isSameName(one: string, other: string): boolean {
  const key = courseKey(one);
  return key !== '' && key === courseKey(other);
}

const trimmed = (text: string): string => text.replaceAll(/^[()\s]+|[()\s]+$/g, '');

/** What tells a section from the others: "Block A", or the end of its name. */
export function sectionName(name: string): string {
  const dot = name.indexOf(' · ');
  if (dot > 0) return name.slice(0, dot);
  const [key, whole] = [
    courseKey(name),
    plain(name)
      .replaceAll(/[-–—:|/]/g, ' ')
      .replaceAll(/\s+/g, ' ')
      .trim(),
  ];
  const rest = trimmed(key && whole.startsWith(key) ? whole.slice(key.length) : whole);
  const at = rest ? plain(name).lastIndexOf(rest) : -1;
  return at < 0 ? name : trimmed(name.slice(at, at + rest.length)) || name;
}
