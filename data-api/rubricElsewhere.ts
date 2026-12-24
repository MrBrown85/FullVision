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

/** With its competencies matched by name in the class it comes to. */
export function broughtTo(to: ClassId, from: ClassId, rubric: WholeRubric): WholeRubric {
  const found = asCopied(rubric, isSameCurriculum(to, from));
  const match = (tagIds: WholeRubric['tagIds']) => matchTags(from, to, tagIds).ids;
  const matched = {
    ...found,
    tagIds: match(found.tagIds),
    rows: found.rows.map(row => ({ ...row, tagIds: match(row.tagIds) })),
  };
  const { rubric: copy }: RubricCopy = copyRubric(matched, freeName(to, rubric.name));
  return copy;
}
