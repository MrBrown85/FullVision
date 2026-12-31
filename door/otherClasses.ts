// The teacher's other classes beside this one: its sections, where its work can be copied, and the copies already there.
import { isSameName, sectionName } from '../data-api/sectionName.ts';
import { kept, noteChoice } from './changes.ts';
import { readClass } from './classes.ts';
import { keepHere, readHere } from './device.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { layer } from './parts.ts';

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

const listed = () => layer().classes.read();

function isSameCourse(one: ClassId, other: ClassId): boolean {
  const [a, b] = [one, other].map(id => listed().find(each => each.id === id));
  if (!a || !b) return false;
  if (a.courses.length && b.courses.length) return a.courses.some(code => b.courses.includes(code));
  return isSameName(a.name, b.name);
}

/** The classes in use but this one: the same course's first, each by name. */
export const readOtherClasses = kept((classId: ClassId): readonly OtherClass[] =>
  listed()
    .flatMap(({ id }) => {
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

const looked = new Set<ClassId>();

/** What this device has of another class is read from it once, behind what is on screen. The server isn't asked. */
function lookHere(id: ClassId): void {
  const { changes } = layer();
  if (looked.has(id) || changes.opened().includes(id)) return;
  looked.add(id);
  changes.open(id).then(noteChoice, reportError);
}

/** By assessment, the copies of it in the classes this device has. */
export const readCopiesThere = kept((classId: ClassId): Readonly<Record<AssessmentId, readonly CopyThere[]>> => {
  const linked = layer()
    .work.list(classId)
    .filter(({ copyGroup }) => copyGroup);
  if (!linked.length) return {};
  const copies = readOtherClasses(classId).flatMap(({ id: other, name, shortName }) => {
    lookHere(other);
    const there = layer().work.list(other);
    return there.map(({ id, copyGroup }) => ({ copyGroup, classId: other, assessmentId: id, name, shortName }));
  });
  return Object.fromEntries(
    linked.flatMap(({ id, copyGroup }) => {
      const there = copies.filter(each => each.copyGroup === copyGroup);
      return there.length ? [[id, there.map(({ copyGroup: _group, ...copy }) => copy)]] : [];
    }),
  );
});

const lastAt = (classId: ClassId): string => `gb-add-from-${classId}`;

/** The class work was last brought here from, on this device. Null for none, or one gone since. */
export const readLastFrom = (classId: ClassId): ClassId | null =>
  readOtherClasses(classId).find(({ id }) => id === readHere(lastAt(classId)))?.id ?? null;

export const keepLastFrom = (classId: ClassId, from: ClassId): void => keepHere(lastAt(classId), from);
