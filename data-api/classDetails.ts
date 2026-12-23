// Class Settings' classes: every one of the teacher's, archived too, read without opening it, and what each says of itself.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import './layer.ts';
import { _classUnavailable } from '../shared/class-state.ts';
import { initData, isClassLoaded, loadClass } from '../shared/data-class-loading.ts';
import { getActiveCourse, isCourseArchived } from '../shared/data-course-list.ts';
import {
  courseBlockLabel,
  normalizeCourseBlock,
  sortCoursesByBlock,
  updateCourse,
} from '../shared/data-courses-terms.ts';
import { tellData } from '../shared/data-heard.ts';
import { COURSES } from '../shared/data.ts';
import { colourOf, readStudents } from './students.ts';

type NotRead = 'offline' | 'failed';

export interface ClassDetails {
  readonly id: ClassId;
  /** The id it had first. A class just made takes the server's a moment later, and is still the same class. */
  readonly firstId: string;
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
  /** Why it did not load, which is not the same as empty. Null when it did. */
  readonly problem: NotRead | null;
  /** Null until the class is read, or when it can't be. */
  readonly students: number | null;
}

/** What was read of a class just made still stands once the server has named it. */
const isClassRead = (classId: ClassId): boolean =>
  classId === getActiveCourse() || isClassLoaded(classId) || isClassLoaded(firstIdOf(classId));

const firstIdOf = (classId: ClassId): string =>
  textOf(fieldsOf(fieldsOf(COURSES)[classId])['__pendingLocalId']) || classId;

export const readClassDetails = kept((classId: ClassId): ClassDetails | null => {
  if (!may(classId, 'view')) return null;
  const row = fieldsOf(fieldsOf(COURSES)[classId]);
  const problem = _classUnavailable[classId] ?? null;
  return {
    id: classId,
    firstId: firstIdOf(classId),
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

/** Reads a class without opening it, then the others in use, one at a time, as today's page does (_cmFollowLoads). */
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
