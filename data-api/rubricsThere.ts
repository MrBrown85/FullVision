// Where the copies of a rubric are, in the teacher's other classes.
import { readClass } from './classes.ts';
import type { ClassId, RubricId } from './ids.ts';
import { readOtherClasses } from './otherClasses.ts';
import { layer } from './parts.ts';
import { lookInClass } from './rubricElsewhere.ts';

export interface RubricCopyThere {
  readonly classId: ClassId;
  readonly rubricId: RubricId;
  readonly className: string;
}

export const copiesIn = (classId: ClassId, group: string): readonly RubricCopyThere[] =>
  layer()
    .rubrics.list(classId)
    .filter(({ copyGroup }) => group !== '' && copyGroup === group)
    .map(({ id }) => ({ classId, rubricId: id, className: readClass(classId)?.name ?? '' }));

/** Once every other class has been brought here. */
export async function whereIs(classId: ClassId, group: string): Promise<readonly RubricCopyThere[]> {
  const others = readOtherClasses(classId).map(({ id }) => id);
  await Promise.all(others.map(lookInClass));
  return others.flatMap(id => copiesIn(id, group));
}
