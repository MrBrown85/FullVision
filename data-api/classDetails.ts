// Class Settings' classes: every one of the teacher's, archived too, read without opening it, and what each says of itself.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, textOf } from './check.ts';
import { readClassProblem } from './classes.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import {
  COURSES,
  courseBlockLabel,
  getActiveCourse,
  initData,
  isClassLoaded,
  isCourseArchived,
  loadClass,
  normalizeCourseBlock,
  sortCoursesByBlock,
  tellData,
  updateCourse,
} from './layer.ts';
import { colourOf, readStudents } from './students.ts';

export interface ClassDetails {
  readonly id: ClassId;
  /** Without its block. */
  readonly name: string;
  /** "A", or a longer label as it was typed. '' for none, as with the next four. */
  readonly block: string;
  /** "Block A" */
  readonly blockLabel: string;
  readonly grade: string;
  readonly description: string;
  readonly lateWork: string;
  readonly archived: boolean;
  /** Its picture's colour. */
  readonly colour: string;
  /** Why it did not load, which is not the same as empty. '' when it did. */
  readonly problem: string;
  /** Null until the class is read, or when it can't be. */
  readonly students: number | null;
}

const isClassRead = (classId: ClassId): boolean => classId === getActiveCourse() || isClassLoaded(classId);

export const readClassDetails = kept((classId: ClassId): ClassDetails | null => {
  if (!may(classId, 'view')) return null;
  const row = fieldsOf(fieldsOf(COURSES)[classId]);
  const problem = readClassProblem(classId);
  return {
    id: classId,
    name: textOf(row['name']),
    block: normalizeCourseBlock(row['block']),
    blockLabel: courseBlockLabel(row),
    grade: textOf(row['gradeLevel']),
    description: textOf(row['description']),
    lateWork: textOf(row['lateWorkPolicy']),
    archived: isCourseArchived(classId),
    colour: colourOf(classId),
    problem,
    students: isClassRead(classId) && !problem ? readStudents(classId, 'lastName').length : null,
  };
});

/** The classes in use, in block order, then the archived ones. */
export const readEveryClass = kept((): readonly ClassDetails[] => {
  const ids = Object.keys(COURSES).map(toClassId);
  const all = ids.flatMap(id => readClassDetails(id) ?? []);
  return [...sortCoursesByBlock(all.filter(c => !c.archived)), ...all.filter(c => c.archived)];
});

/** Reads a class without opening it, then the others in use, one at a time. */
export async function readClassesIn(first: ClassId): Promise<void> {
  const others = readEveryClass().filter(c => !c.archived);
  for (const id of [first, ...others.map(c => c.id)]) {
    if (isClassRead(id)) continue;
    await loadClass(id);
    tellData('data');
  }
}

/** For a class that did not load (`problem`). */
export async function readClassAgain(classId: ClassId): Promise<void> {
  await initData(classId);
  tellData('data');
}

/** What the teacher types about a class. Its grade level is not here: it can change how a percent rounds. */
export type TypedDetail = 'name' | 'block' | 'description' | 'lateWork';
export type DetailRefusal = 'not allowed' | 'blank name';

/** Null when it is saved, trimmed. Everything but the name can be emptied. */
export function saveClassDetail(classId: ClassId, detail: TypedDetail, typed: string): DetailRefusal | null {
  if (!may(classId, 'manage')) return 'not allowed';
  const text = typed.trim();
  if (detail === 'name' && !text) return 'blank name';
  if (detail === 'block') updateCourse(classId, { block: normalizeCourseBlock(text) });
  else if (detail === 'lateWork') updateCourse(classId, { lateWorkPolicy: text || null });
  else updateCourse(classId, { [detail]: text });
  return null;
}
