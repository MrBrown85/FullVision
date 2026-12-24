// The same assessment in the teacher's other classes, by its title, for one pile with two classes' papers in it.
import { may } from './access.ts';
import { readReceivers } from './addWork.ts';
import { readAssessments } from './assessments.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf } from './check.ts';
import { readEveryClass } from './classDetails.ts';
import { isClassRead } from './classes.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import './layer.ts';
import { loadClass } from '../shared/data-class-loading.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { refreshStudentWork } from '../shared/data-student-work.ts';
import { _isUuid } from '../shared/data-utilities.ts';

/** One assessment of one class. */
export interface WorkPlace {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
}

export interface SameWork extends WorkPlace {
  readonly className: string;
}

const plain = (title: string): string => title.toLowerCase().replace(/\s+/g, ' ').trim();
const isSaved = (id: string): boolean => inDemoMode() || _isUuid(id);

/** Capitals and spaces in the title don't matter. Not an archived class, one still saving, or a draft. */
export const readSameWork = kept((classId: ClassId, assessmentId: AssessmentId): readonly SameWork[] => {
  const title = plain(readAssessments(classId).find(({ id }) => id === assessmentId)?.title ?? '');
  if (!title) return [];
  return readEveryClass().flatMap(({ id, name, archived }) => {
    if (id === classId || archived || !isSaved(id)) return [];
    const same = readAssessments(id).find(piece => plain(piece.title) === title);
    // A class not read yet is looked at again when it is turned on.
    if (!same || (isClassRead(id) && !readReceivers(id, same.id)?.length)) return [];
    return [{ classId: id, assessmentId: same.id, className: name }];
  });
});

/** Reads the other class without opening it. `saving`: one of its students isn't on the server yet. */
export async function readOtherClass({ classId, assessmentId }: WorkPlace): Promise<'read' | 'saving' | 'failed'> {
  if (!may(classId, 'edit')) return 'failed';
  await loadClass(classId);
  const { error } = fieldsOf(await refreshStudentWork(classId, { force: true }));
  noteChoice();
  const receivers = readReceivers(classId, assessmentId);
  if (error || !receivers?.length) return 'failed';
  return receivers.every(({ studentId }) => isSaved(studentId)) ? 'read' : 'saving';
}

/** The class's assessments work can be added to, in its own order. */
export const readTakers = kept((classId: ClassId): readonly { readonly id: AssessmentId; readonly title: string }[] =>
  readAssessments(classId)
    .filter(({ id }) => readReceivers(classId, id)?.length)
    .map(({ id, title }) => ({ id, title: title || 'Untitled' })),
);
