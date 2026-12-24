import { readClass } from '../../../data-api/classes.ts';
import { readAssignments } from '../../../data-api/classAssignments.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import css from './WorkLine.module.css';

/** Under a box's title: "Light Refraction Lab · Science 8". */
export function WorkLine({
  classId,
  assessmentId,
}: {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
}) {
  const title = useDoor(() => readAssignments(classId).find(({ id }) => id === assessmentId)?.title);
  const name = useDoor(() => readClass(classId)?.name);
  return <p className={css['line']}>{[title, name].filter(Boolean).join(' · ')}</p>;
}
