// The same work in the teacher's other classes: a piece copied to them, and still linked.
import type { AssessmentId, ClassId } from './ids.ts';
import { bring } from './open.ts';
import { layer } from './parts.ts';

/** A copy, in a class that is now loaded: its results can be read. */
export interface WorkCopy {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  /** "Science 8 (B)". */
  readonly className: string;
}

/** Finds them, and has their classes ready to read. None for work that was never copied. A class that can't come now is
    left out. */
export async function findCopies(classId: ClassId, assessmentId: AssessmentId): Promise<readonly WorkCopy[]> {
  const { classes, work } = layer();
  const group = work.read(classId, assessmentId)?.copyGroup;
  const others = group ? classes.read().filter(({ id, isArchived }) => id !== classId && !isArchived) : [];
  await Promise.allSettled(others.map(({ id }) => bring(id)));
  return others.flatMap(({ id, name }) =>
    work
      .list(id)
      .filter(({ copyGroup, isDraft }) => copyGroup === group && !isDraft)
      .map(copy => ({ classId: id, assessmentId: copy.id, className: name })),
  );
}
