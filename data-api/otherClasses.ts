// The teacher's other classes beside this one, where its work can be copied.
// The rules are today's (teacher/assessment-copy.ts), which has no home in shared/.
import { kept } from './changes.ts';
import { readClass } from './classes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import './layer.ts';
import { COURSES } from '../shared/data.ts';

export interface OtherClass {
  readonly id: ClassId;
  /** "Block A · English 9" */
  readonly name: string;
  /** "Block A" */
  readonly shortName: string;
  readonly isSameCourse: boolean;
}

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

function isSameCourse(one: ClassId, other: ClassId): boolean {
  const [a, b] = [one, other].map(id => fieldsOf(fieldsOf(COURSES)[id]));
  const [tagsA, tagsB] = [listOf(a?.['curriculumTags']), listOf(b?.['curriculumTags'])];
  if (tagsA.length && tagsB.length) return tagsA.some(tag => tagsB.includes(tag));
  const key = courseKey(textOf(a?.['name']));
  return key !== '' && key === courseKey(textOf(b?.['name']));
}

const trimmed = (text: string): string => text.replaceAll(/^[()\s]+|[()\s]+$/g, '');

/** What tells a section from the others: "Block A", or the end of its name. */
function sectionName(name: string): string {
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

/** The classes in use but this one: the same course's first, each by name. */
export const readOtherClasses = kept((classId: ClassId): readonly OtherClass[] =>
  Object.keys(COURSES)
    .map(toClassId)
    .flatMap(id => {
      const each = readClass(id);
      if (id === classId || !each || each.archived) return [];
      return [{ id, name: each.name, shortName: sectionName(each.name), isSameCourse: isSameCourse(classId, id) }];
    })
    .sort((a, b) => Number(b.isSameCourse) - Number(a.isSameCourse) || a.name.localeCompare(b.name)),
);
