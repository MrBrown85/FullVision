// A grade's BC courses as a teacher picks from them.
import type { BcCourse } from '../../../data-api/curriculum.ts';
import { readCourse } from '../../../data-api/curriculum.ts';

/** A grade with more than this has a box to find one, and headings. */
const LONG = 20;

export interface CourseGroup {
  /** '' when the list is short. */
  readonly subject: string;
  readonly courses: readonly BcCourse[];
}

/** What a teacher may call a subject whose own name, and its courses' names, are in French. */
const ALSO: Readonly<Record<string, string>> = { 'Français langue seconde - immersion': 'French Immersion' };

/** Capitals and accents make no difference. */
const plain = (text: string): string => text.normalize('NFD').replaceAll(/\p{M}/gu, '').toLowerCase();

export function findCourses(
  courses: readonly BcCourse[],
  find: string,
): { readonly isLong: boolean; readonly groups: readonly CourseGroup[] } {
  const isLong = courses.length > LONG;
  const words = plain(find).split(/\s+/).filter(Boolean);
  const found = courses.filter(({ name, subject }) => {
    const said = plain(`${name} ${subject} ${ALSO[subject] ?? ''}`);
    return words.every(word => said.includes(word));
  });
  if (!isLong) return { isLong, groups: found.length ? [{ subject: '', courses: found }] : [] };
  const subjects = [...new Set(found.map(({ subject }) => subject))].sort();
  return {
    isLong,
    groups: subjects.map(subject => ({ subject, courses: found.filter(each => each.subject === subject) })),
  };
}

/** "13 Competencies · 5 Folders" */
export function courseCounts({ competencies, folders }: BcCourse): string {
  const said = `${competencies} ${competencies === 1 ? 'Competency' : 'Competencies'}`;
  return folders ? `${said} · ${folders} ${folders === 1 ? 'Folder' : 'Folders'}` : said;
}

/** "2 courses selected · 41 competencies" */
export function picksSaid(picked: readonly string[]): string {
  const count = picked.reduce((sum, key) => sum + (readCourse(key)?.competencies ?? 0), 0);
  return `${picked.length} ${picked.length === 1 ? 'course' : 'courses'} selected · ${count} competencies`;
}
