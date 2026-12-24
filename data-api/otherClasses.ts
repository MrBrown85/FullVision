// The teacher's other classes beside this one: its sections, where its work can be copied, and the copies already there.
// The rules are today's (teacher/assessment-copy.ts), which has no home in shared/.
import { kept } from './changes.ts';
import { readClass } from './classes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { toAssessmentId, toClassId } from './ids.ts';
import './layer.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { _safeLSSet, _safeParseLS } from '../shared/data-local-copies.ts';
import { COURSES } from '../shared/data.ts';

export interface OtherClass {
  readonly id: ClassId;
  /** "Block A · English 9" */
  readonly name: string;
  /** "Block A" */
  readonly shortName: string;
  readonly isSameCourse: boolean;
}

/** The same work in another class. */
export interface CopyThere {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly name: string;
  readonly shortName: string;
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

/** This class and its other sections, for a switch between them. None when there are no others, or more than three. */
export const readSections = kept((classId: ClassId): readonly Omit<OtherClass, 'isSameCourse'>[] => {
  const others = readOtherClasses(classId).filter(each => each.isSameCourse);
  const own = readClass(classId);
  if (!own || !others.length || others.length > 3) return [];
  return [
    { id: classId, name: own.name, shortName: sectionName(own.name) },
    ...others.map(({ id, name, shortName }) => ({ id, name, shortName })),
  ];
});

/** By assessment, the copies of it in the classes this device has. */
export const readCopiesThere = kept((classId: ClassId): Readonly<Record<AssessmentId, readonly CopyThere[]>> => {
  const copies = new Map<unknown, CopyThere[]>();
  for (const { id: other, name, shortName } of readOtherClasses(classId))
    for (const row of listOf(getAssessments(other)).map(fieldsOf)) {
      const group = row['copyGroup'];
      if (!group) continue;
      const copy = { classId: other, assessmentId: toAssessmentId(row['id']), name, shortName };
      copies.set(group, [...(copies.get(group) ?? []), copy]);
    }
  return Object.fromEntries(
    listOf(getAssessments(classId))
      .map(fieldsOf)
      .flatMap(row => {
        const there = row['copyGroup'] ? copies.get(row['copyGroup']) : undefined;
        return there ? [[textOf(row['id']), there]] : [];
      }),
  );
});

const lastAt = (classId: ClassId): string => `gb-add-from-${classId}`;

/** The class work was last brought here from, on this device. Null for none, or one gone since. */
export const readLastFrom = (classId: ClassId): ClassId | null =>
  readOtherClasses(classId).find(({ id }) => id === _safeParseLS(lastAt(classId), null))?.id ?? null;

export function keepLastFrom(classId: ClassId, from: ClassId): void {
  _safeLSSet(lastAt(classId), JSON.stringify(from));
}
