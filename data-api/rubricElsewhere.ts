// A rubric of another of the teacher's classes, brought to this one. A copy is linked to nothing.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { loadClass as load } from '../shared/data-class-loading.ts';
import { COURSES } from '../shared/data.ts';
import { matchTags } from './matching.ts';
import type { RubricCopy } from './rubricSave.ts';
import { copyRubric } from './rubricSave.ts';
import type { WholeRubric } from './wholeRubric.ts';
import { freeName } from './wholeRubric.ts';

/** Loads another class without going to it. Never fails: a class that didn't come has nothing in it. */
export async function lookInClass(classId: ClassId): Promise<void> {
  await Promise.resolve<unknown>(load(classId)).catch(() => {});
  noteChoice();
}

const courseCodes = (classId: ClassId): string =>
  listOf(fieldsOf(fieldsOf(COURSES)[classId])['curriculumTags'])
    .map(textOf)
    .sort()
    .join(' ');

/** Linked to exactly the same BC courses, and to at least one. Only then do a copy's competencies come with it. */
export const isSameCurriculum = kept(
  (one: ClassId, other: ClassId): boolean => courseCodes(one) !== '' && courseCodes(one) === courseCodes(other),
);

const bare = (rubric: WholeRubric): WholeRubric => ({
  ...rubric,
  tagIds: [],
  rows: rubric.rows.map(row => ({ ...row, tagIds: [] })),
});

/** As it would arrive, to look at. */
export const asCopied = (rubric: WholeRubric, isSame: boolean): WholeRubric => (isSame ? rubric : bare(rubric));

/** A copy with its competencies matched by name in the class it comes to. */
export function clonedTo(to: ClassId, from: ClassId, rubric: WholeRubric, name = rubric.name): WholeRubric {
  const match = (tagIds: WholeRubric['tagIds']) => matchTags(from, to, tagIds).ids;
  const matched = {
    ...rubric,
    tagIds: match(rubric.tagIds),
    rows: rubric.rows.map(row => ({ ...row, tagIds: match(row.tagIds) })),
  };
  const { rubric: copy }: RubricCopy = copyRubric(matched, name);
  return copy;
}

/** The one a teacher picks from another class: its competencies come only from the same curriculum. */
export const broughtTo = (to: ClassId, from: ClassId, rubric: WholeRubric): WholeRubric =>
  clonedTo(to, from, asCopied(rubric, isSameCurriculum(to, from)), freeName(to, rubric.name));
