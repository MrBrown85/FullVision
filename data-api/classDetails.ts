// Class Settings' classes: every one of the teacher's, archived too, read without opening it, and what each says of itself.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, textOf } from './check.ts';
import { firstIdOf, hasSavedCopy, isClassRead, readClassState } from './classes.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import {
  _classUnavailable,
  COURSES,
  courseBlockLabel,
  courseLoadFailed,
  ensureClassFresh,
  getActiveCourse,
  initData,
  isCourseArchived,
  isSupabaseDegraded,
  loadClass,
  normalizeCourseBlock,
  retrySupabaseRecovery,
  sortCoursesByBlock,
  tellData,
  updateCourse,
} from './layer.ts';
import { isOffline } from './saving.ts';
import { colourOf, readStudents } from './students.ts';

type NotRead = 'offline' | 'failed';

export interface ClassDetails {
  readonly id: ClassId;
  /** `firstIdOf` */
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
  /** Why there is nothing of it to show, which is not the same as empty. Null when there is. */
  readonly problem: NotRead | null;
  /** Null until that is known (`readClassState`), or when it can't be. */
  readonly students: number | null;
}

export const readClassDetails = kept((classId: ClassId): ClassDetails | null => {
  if (!may(classId, 'view')) return null;
  const row = fieldsOf(fieldsOf(COURSES)[classId]);
  const state = readClassState(classId);
  const held = isClassRead(classId) && !_classUnavailable[classId] ? readStudents(classId, 'lastName').length : 0;
  const isEmpty = state === 'here' || state === 'offline' || (state === 'failed' && hasSavedCopy(classId));
  const students = held || (isEmpty ? 0 : null);
  const problem = _classUnavailable[classId] ?? (isOffline() ? 'offline' : 'failed');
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
    problem: students === null && state === 'failed' ? problem : null,
    students,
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
    if (id === getActiveCourse() || isClassRead(id)) continue; // the open one is the page's own load
    await loadClass(id);
    tellData('data');
  }
}

/** For a class that did not load (`problem`, or the state `failed`). Ends when the server has answered, or hasn't. */
export async function readClassAgain(classId: ClassId): Promise<void> {
  await retrySupabaseRecovery(); // the server was left out since the start: nothing else asks it
  if (!isSupabaseDegraded())
    // Its saved copy is here and only the check of it failed: opening it again would lock the page and not wait.
    await (isClassRead(classId) && !courseLoadFailed(classId) ? ensureClassFresh(classId) : initData(classId));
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
