// Class Settings' classes: every one of the teacher's, archived too, read without opening it, and what each says of itself.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, textOf } from './check.ts';
import { readClassProblem } from './classes.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import {
  _AVATAR_COLORS,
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
import type { Saved } from './marks.ts';
import { readStudents } from './students.ts';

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

/** Today's colour for a class, worked out from its id. */
function colourOf(classId: ClassId): string {
  const sum = Array.from(classId).reduce((so, letter) => ((so << 5) - so + letter.charCodeAt(0)) | 0, 0);
  return _AVATAR_COLORS[Math.abs(sum) % _AVATAR_COLORS.length] ?? '';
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

/** Only what students and families never see. The class's name, block and late work policy reach them. */
export function saveDescription(classId: ClassId, description: string): Saved {
  if (!may(classId, 'manage')) return { saved: false, why: 'not allowed' };
  updateCourse(classId, { description: description.trim() });
  return { saved: true };
}
