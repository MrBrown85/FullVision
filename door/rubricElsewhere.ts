// A rubric of another of the teacher's classes, brought to this one. A copy is linked to nothing.
import { asCopied } from '../data-api/rubricElsewhere.ts';
import { kept, noteChoice } from './changes.ts';
import type { ClassId } from './ids.ts';
import { matchTags } from './matching.ts';
import { bring } from './open.ts';
import { layer } from './parts.ts';
import type { WholeRubric } from './wholeRubric.ts';
import { freeName, newBoxId, newRowId, newRubricId } from './wholeRubric.ts';

export { asCopied } from '../data-api/rubricElsewhere.ts';

/** Loads another class without going to it. Never fails: a class that didn't come has nothing in it. */
export async function lookInClass(classId: ClassId): Promise<void> {
  await bring(classId).catch(() => undefined);
  noteChoice();
}

const courseCodes = (classId: ClassId): string =>
  [...(layer().things.read(classId, 'class', classId)?.courses ?? [])].sort().join(' ');

/** Linked to exactly the same BC courses, and to at least one. Only then do a copy's competencies come with it. */
export const isSameCurriculum = kept(
  (one: ClassId, other: ClassId): boolean => courseCodes(one) !== '' && courseCodes(one) === courseCodes(other),
);

/** A copy with its competencies matched by name in the class it comes to, and rows of its own there. */
export function clonedTo(to: ClassId, from: ClassId, rubric: WholeRubric, name = rubric.name): WholeRubric {
  const match = (tagIds: WholeRubric['tagIds']) => matchTags(from, to, tagIds).ids;
  const rows = rubric.rows.map(row => ({
    ...row,
    id: newRowId(),
    tagIds: match(row.tagIds),
    boxes: row.boxes.map(box => ({ ...box, id: newBoxId() })),
  }));
  return { ...rubric, id: newRubricId(), name, copyGroup: '', tagIds: match(rubric.tagIds), rows };
}

/** The one a teacher picks from another class: its competencies come only from the same curriculum. */
export const broughtTo = (to: ClassId, from: ClassId, rubric: WholeRubric): WholeRubric =>
  clonedTo(to, from, asCopied(rubric, isSameCurriculum(to, from)), freeName(to, rubric.name));
