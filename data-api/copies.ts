// The same work in the teacher's other classes: a piece copied to them, and still linked.
import { readAssessments } from './assessments.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { readClass } from './classes.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { toAssessmentId, toClassId } from './ids.ts';
import './layer.ts';
import { loadClass } from '../shared/data-class-loading.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { listAssessmentCopies } from '../shared/data-rpc-wrappers.ts';
import { COURSES } from '../shared/data.ts';
import { pieceOf } from './piece.ts';

/** A copy, in a class that is now loaded: its results can be read. */
export interface WorkCopy {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  /** "Science 8 (B)". */
  readonly className: string;
}

/** In the order the teacher keeps their classes. */
function inClassOrder(copies: readonly WorkCopy[]): readonly WorkCopy[] {
  const classes = fieldsOf(COURSES);
  const made = Object.keys(classes);
  const placeOf = ({ classId }: WorkCopy) => numberOf(fieldsOf(classes[classId])['displayOrder']);
  return [...copies].sort((a, b) => {
    const [first, second] = [placeOf(a), placeOf(b)];
    if (first !== null && second !== null && first !== second) return first - second;
    return made.indexOf(a.classId) - made.indexOf(b.classId);
  });
}

async function onServer(classId: ClassId, copyGroup: string): Promise<readonly WorkCopy[]> {
  const { data } = fieldsOf(await listAssessmentCopies(copyGroup));
  return listOf(data).flatMap(row => {
    const copy = fieldsOf(row);
    const other = toClassId(copy['course_id']);
    const own = readClass(other);
    if (other === classId || !own) return [];
    return [
      {
        classId: other,
        assessmentId: toAssessmentId(copy['assessment_id']),
        className: textOf(copy['course_name']) || own.name,
      },
    ];
  });
}

/** Demo Mode has every class on this device. */
function inDemo(classId: ClassId, copyGroup: string): readonly WorkCopy[] {
  return Object.keys(fieldsOf(COURSES)).flatMap(key => {
    const other = toClassId(key);
    const own = readClass(other);
    if (other === classId || !own || own.archived) return [];
    return readAssessments(other)
      .filter(({ id }) => pieceOf(other, id)?.['copyGroup'] === copyGroup)
      .map(({ id }) => ({
        classId: other,
        assessmentId: id,
        className: textOf(fieldsOf(fieldsOf(COURSES)[other])['name']),
      }));
  });
}

/** Finds them and loads their classes. None for work that was never copied, or when the server can't be reached. */
export async function findCopies(classId: ClassId, assessmentId: AssessmentId): Promise<readonly WorkCopy[]> {
  const copyGroup = textOf(pieceOf(classId, assessmentId)?.['copyGroup']);
  if (!copyGroup) return [];
  const copies = inDemoMode() ? inDemo(classId, copyGroup) : await onServer(classId, copyGroup);
  await Promise.all(copies.map(copy => loadClass(copy.classId)));
  return inClassOrder(copies);
}
