// The same assessment in the teacher's other classes, by its title, for one pile with two classes' papers in it.
import { may } from './access.ts';
import { readReceivers } from './addWork.ts';
import { readAssessments } from './assessments.ts';
import { kept } from './changes.ts';
import { readEveryClass } from './classDetails.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { bring } from './open.ts';
import { sendNow } from './sending.ts';

/** One assessment of one class. */
export interface WorkPlace {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
}

export interface SameWork extends WorkPlace {
  readonly className: string;
}

const plain = (title: string): string => title.toLowerCase().replace(/\s+/g, ' ').trim();

/** Capitals and spaces in the title don't matter. Not an archived class, or a draft. */
export const readSameWork = kept((classId: ClassId, assessmentId: AssessmentId): readonly SameWork[] => {
  const title = plain(readAssessments(classId).find(({ id }) => id === assessmentId)?.title ?? '');
  if (!title) return [];
  return readEveryClass().flatMap(({ id, name, archived }) => {
    if (id === classId || archived) return [];
    const same = readAssessments(id).find(piece => plain(piece.title) === title);
    return same && readReceivers(id, same.id)?.length ? [{ classId: id, assessmentId: same.id, className: name }] : [];
  });
});

/** Reads the other class without opening it. */
export async function readOtherClass({ classId, assessmentId }: WorkPlace): Promise<'read' | 'failed'> {
  if (!may(classId, 'edit')) return 'failed';
  try {
    await bring(classId);
    await sendNow(classId);
  } catch {
    return 'failed';
  }
  return readReceivers(classId, assessmentId)?.length ? 'read' : 'failed';
}

/** The class's assessments work can be added to, in its own order. */
export const readTakers = kept((classId: ClassId): readonly { readonly id: AssessmentId; readonly title: string }[] =>
  readAssessments(classId)
    .filter(({ id }) => readReceivers(classId, id)?.length)
    .map(({ id, title }) => ({ id, title: title || 'Untitled' })),
);
