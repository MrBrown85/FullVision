// Where the copies of a rubric are, in the teacher's other classes.
import { fieldsOf, listOf } from './check.ts';
import { readClass } from './classes.ts';
import type { ClassId, RubricId } from './ids.ts';
import { toClassId, toRubricId } from './ids.ts';
import './layer.ts';
import { readOtherClasses } from './otherClasses.ts';
import { lookInClass } from './rubricElsewhere.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { listRubricCopies } from '../shared/data-rpc-wrappers.ts';
import { getRubrics } from '../shared/data-rubrics.ts';

export interface RubricCopyThere {
  readonly classId: ClassId;
  readonly rubricId: RubricId;
  readonly className: string;
}

export const copiesIn = (classId: ClassId, group: string): readonly RubricCopyThere[] =>
  listOf(getRubrics(classId))
    .map(fieldsOf)
    .filter(rubric => group !== '' && rubric['copyGroup'] === group)
    .map(rubric => ({
      classId,
      rubricId: toRubricId(rubric['id']),
      className: readClass(classId)?.name ?? '',
    }));

/** Demo Mode has every class on this device. Signed in, the server says which have one. */
export async function whereIs(classId: ClassId, group: string): Promise<readonly RubricCopyThere[]> {
  const others = readOtherClasses(classId).map(({ id }) => id);
  const found = inDemoMode()
    ? others
    : listOf(fieldsOf(await listRubricCopies(group))['data'])
        .map(row => toClassId(fieldsOf(row)['course_id']))
        .filter(id => others.includes(id));
  await Promise.all(found.map(lookInClass));
  return found.flatMap(id => copiesIn(id, group));
}
