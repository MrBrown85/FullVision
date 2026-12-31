// Class Settings' classes: every one of the teacher's, archived too, read without opening it, and what each says of itself.
import { courseBlockLabel, normalizeCourseBlock, sortCoursesByBlock } from '../shared/data-courses-terms.ts';
import { may } from './access.ts';
import { classEdits } from './asIf.ts';
import { kept } from './changes.ts';
import { readClassProblem, readClassState } from './classes.ts';
import type { GradeMove } from './classMoves.ts';
import { gradeMoves } from './classMoves.ts';
import type { ClassId } from './ids.ts';
import { bring, isHere } from './open.ts';
import { layer } from './parts.ts';
import { colourOf } from './students.ts';
import type { NotRead } from '../data-api/notRead.ts';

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

/** What the teacher types about a class. A new grade level can move grades: `movesOfGradeLevel` says whose, and is asked
    first. */
export type TypedDetail = 'name' | 'grade' | 'block' | 'description' | 'lateWork';

export type DetailRefusal = 'not allowed' | 'blank name';

export const readClassDetails = kept((classId: ClassId): ClassDetails | null => {
  const row = layer()
    .classes.read()
    .find(({ id }) => id === classId);
  if (!row) return null;
  return {
    id: classId,
    firstId: classId, // an id never changes here
    name: row.name,
    block: normalizeCourseBlock(row.block),
    blockLabel: courseBlockLabel(row),
    grade: row.grade ?? '',
    description: row.description ?? '',
    lateWork: row.lateWork ?? '',
    archived: row.isArchived,
    colour: colourOf(classId),
    problem: readClassState(classId) === 'coming' ? null : readClassProblem(classId),
    students: isHere(classId) ? layer().students.list(classId).length : null,
  };
});

/** Nothing to do: whatever asks the server for a class counts there as opening it (database/functions/exchange.sql), which
    keeps its photos another year. */
export const noteOpened = (_classId: ClassId): void => undefined;

/** The classes in use, in block order, then the archived ones. */
export const readEveryClass = kept((): readonly ClassDetails[] => {
  const all = layer()
    .classes.read()
    .flatMap(({ id }) => readClassDetails(id) ?? []);
  return [...sortCoursesByBlock(all.filter(c => !c.archived)), ...all.filter(c => c.archived)];
});

/** Reads a class without opening it, then the others in use, one at a time. */
export async function readClassesIn(first: ClassId): Promise<void> {
  const others = readEveryClass().filter(c => !c.archived);
  // One that can't be had says so itself (`problem`).
  for (const id of new Set([first, ...others.map(c => c.id)])) await bring(id).catch(() => undefined);
}

const FIELDS = {
  name: 'name',
  grade: 'grade',
  block: 'block',
  description: 'description',
  lateWork: 'lateWork',
} as const satisfies Record<TypedDetail, string>;

/** Null when it is saved, trimmed. Everything but the name can be emptied. */
export function saveClassDetail(classId: ClassId, detail: TypedDetail, typed: string): DetailRefusal | null {
  if (!may(classId, 'manage')) return 'not allowed';
  const text = typed.trim();
  if (detail === 'name' && !text) return 'blank name';
  const put = detail === 'block' ? normalizeCourseBlock(text) : text;
  layer().things.set(classId, 'class', classId, { [FIELDS[detail]]: put || null });
  return null;
}

/** Whose grades would change with this grade level: Show the % As follows it until a teacher sets it. */
export const movesOfGradeLevel = (classId: ClassId, typed: string): readonly GradeMove[] | null =>
  gradeMoves(classId, classEdits(classId, { grade: typed.trim() || null }));
