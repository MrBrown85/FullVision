// Class Settings' classes: every one of the teacher's, archived too, read without opening it, and what each says of itself.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, textOf } from './check.ts';
import { firstIdOf, isClassRead, readClassState } from './classes.ts';
import type { GradeMove } from './classMoves.ts';
import { gradeMoves } from './classMoves.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import './layer.ts';
import { _classUnavailable } from '../shared/class-state.ts';
import { loadClass } from '../shared/data-class-loading.ts';
import { getActiveCourse, isCourseArchived } from '../shared/data-course-list.ts';
import {
  courseBlockLabel,
  normalizeCourseBlock,
  sortCoursesByBlock,
  updateCourse,
  noteClassOpenedSoon,
} from '../shared/data-courses-terms.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { tellData } from '../shared/data-heard.ts';
import { _loadCourseFromLS } from '../shared/data-local-copies.ts';
import { _cache } from '../shared/data-state.ts';
import { COURSES } from '../shared/data.ts';
import { hasSavedCopy } from './readAgain.ts';
import type { NotRead } from './notRead.ts';
import { isOffline } from './saving.ts';
import { colourOf, readStudents } from './students.ts';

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
/** Looking at a class here, archived or not, keeps its photos another year. Told once a day; nothing in Demo Mode. */
export const noteOpened = (classId: ClassId): void => noteClassOpenedSoon(classId, true);

export const readEveryClass = kept((): readonly ClassDetails[] => {
  const ids = Object.keys(COURSES).map(toClassId);
  const all = ids.flatMap(id => readClassDetails(id) ?? []);
  return [...sortCoursesByBlock(all.filter(c => !c.archived)), ...all.filter(c => c.archived)];
});

/** Reads a class without opening it, then the others in use, one at a time, as today's page does (_cmFollowLoads). */
export async function readClassesIn(first: ClassId): Promise<void> {
  const others = readEveryClass().filter(c => !c.archived);
  for (const id of [first, ...others.map(c => c.id)]) {
    if (id === getActiveCourse()) continue; // the page's own load
    // Demo Mode's classes are all on this device and count as read, so `loadClass` leaves them there: every read of one
    // would go through its whole saved copy again.
    if (inDemoMode() && !fieldsOf(fieldsOf(_cache)['students'])[id]) {
      _loadCourseFromLS(id);
      tellData('data');
    }
    if (isClassRead(id)) continue;
    await loadClass(id);
    tellData('data');
  }
}

/** What the teacher types about a class. A new grade level can move grades: `movesOfGradeLevel` says whose, and is asked
    first. */
export type TypedDetail = 'name' | 'grade' | 'block' | 'description' | 'lateWork';
export type DetailRefusal = 'not allowed' | 'blank name';

/** Null when it is saved, trimmed. Everything but the name can be emptied. */
export function saveClassDetail(classId: ClassId, detail: TypedDetail, typed: string): DetailRefusal | null {
  if (!may(classId, 'manage')) return 'not allowed';
  const text = typed.trim();
  if (detail === 'name' && !text) return 'blank name';
  if (detail === 'block') updateCourse(classId, { block: normalizeCourseBlock(text) });
  else if (detail === 'grade') updateCourse(classId, { gradeLevel: text });
  else if (detail === 'lateWork') updateCourse(classId, { lateWorkPolicy: text || null });
  else updateCourse(classId, { [detail]: text });
  return null;
}

/** Whose grades would change with this grade level: Show the % As follows it until a teacher sets it. */
export const movesOfGradeLevel = (classId: ClassId, typed: string): readonly GradeMove[] | null =>
  gradeMoves(classId, { course: { gradeLevel: typed.trim() } });
