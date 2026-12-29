// The cards of the iPhone's grader in order, and what it says at the end of them.
import { readAssignments } from '../../../data-api/classAssignments.ts';
import type { Block } from '../../../data-api/blocks.ts';
import { readBlocks } from '../../../data-api/blocks.ts';
import { readGiven } from '../../../data-api/grading.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { readMark } from '../../../data-api/marks.ts';
import { isReturning } from '../../../data-api/returnSoon.ts';
import { readReturnLists } from '../../../data-api/returns.ts';
import { readStudents } from '../../../data-api/students.ts';
import { holdsGrades, takesWork } from '../../../data-api/waiting.ts';
import { LABELS } from './labels.ts';
import { blockOf, nameOfBlock } from './phoneGrader.ts';

interface PhoneGradePage {
  readonly assessmentId: AssessmentId;
  /** Whose mark the card shows. */
  readonly studentId: StudentId;
  /** Everyone it grades. */
  readonly students: readonly StudentId[];
  readonly name: string;
  readonly isGraded: boolean;
  /** "Lab Report · Not In", where the cards are one student's pieces. '' for a class's. */
  readonly piece: string;
}

/** all: everyone. toGrade: only those whose work waits. these: `students`, in their order. pieces: the first of `students`'
 * own work to grade, and then what isn't in. */
type PhoneQueue = 'all' | 'toGrade' | 'these' | 'pieces';

const pageOf = (classId: ClassId, assessmentId: AssessmentId, block: Block): PhoneGradePage => ({
  assessmentId,
  studentId: block.studentId,
  students: block.graded,
  name: nameOfBlock(block, readStudents(classId, 'lastName')),
  isGraded: readGiven(classId, block.studentId, assessmentId) !== null,
  piece: '',
});

/** One student's work to grade, the newest first, then what isn't in. The piece it was opened on is always there. */
function piecesOf(classId: ClassId, openOn: AssessmentId, studentId: StudentId): readonly PhoneGradePage[] {
  const all = readAssignments(classId).filter(({ isDraft }) => !isDraft);
  const inOrder = [...all].sort((a, b) => b.assigned.localeCompare(a.assigned));
  const waits = (list: 'toGrade' | 'notIn') =>
    inOrder.filter(({ id }) => takesWork(classId, id) && readReturnLists(classId, id)?.[list].includes(studentId));
  const listed = [...waits('toGrade'), ...waits('notIn')];
  const first = listed.some(({ id }) => id === openOn) ? [] : inOrder.filter(({ id }) => id === openOn);
  const name = readStudents(classId, 'lastName').find(({ id }) => id === studentId)?.name ?? '';
  return [...first, ...listed].flatMap(({ id, title }) => {
    const block = blockOf(classId, id, studentId);
    if (!block) return [];
    const isOut = readReturnLists(classId, id)?.notIn.includes(studentId) ?? false;
    const isMissing = readMark({ classId, studentId, assessmentId: id }).status === 'missing';
    const stands = isOut ? (isMissing ? LABELS.missing : 'Not In') : '';
    return { ...pageOf(classId, id, block), name, piece: [title, stands].filter(Boolean).join(' · ') };
  });
}

export function readPhoneGradePages(
  classId: ClassId,
  assessmentId: AssessmentId,
  queue: PhoneQueue,
  students: readonly StudentId[],
): readonly PhoneGradePage[] {
  const [one] = students;
  if (queue === 'pieces') return one ? piecesOf(classId, assessmentId, one) : [];
  const blocks = readBlocks(classId, assessmentId);
  const waiting = queue === 'toGrade' ? (readReturnLists(classId, assessmentId)?.toGrade ?? []) : [];
  const ids = queue === 'these' ? students : waiting;
  const placeOf = ({ graded }: Block) => ids.findIndex(id => graded.includes(id));
  const listed = ids.length ? blocks.filter(block => placeOf(block) >= 0) : blocks;
  const inOrder = queue === 'these' ? [...listed].sort((a, b) => placeOf(a) - placeOf(b)) : listed;
  return inOrder.map(block => pageOf(classId, assessmentId, block));
}

interface PhoneNextPiece {
  readonly id: AssessmentId;
  readonly title: string;
}

interface PhoneCaughtUp {
  /** "24 returned · 2 not handed in". */
  readonly line: string;
  /** The next piece with work waiting, the newest first. */
  readonly next: PhoneNextPiece | null;
}

/** All Caught Up. A Return on its way counts as returned. */
export function readPhoneCaughtUp(classId: ClassId, assessmentId: AssessmentId): PhoneCaughtUp {
  const holds = holdsGrades(classId);
  const lists = readReturnLists(classId, assessmentId);
  const going = readBlocks(classId, assessmentId).filter(({ studentId }) =>
    isReturning(classId, assessmentId, studentId),
  );
  const isDone = (id: StudentId): boolean =>
    holds
      ? going.some(({ graded }) => graded.includes(id)) || (lists?.returned.includes(id) ?? false)
      : readGiven(classId, id, assessmentId) !== null;
  const done = readStudents(classId, 'lastName').filter(({ id }) => isDone(id)).length;
  const out = lists?.notIn.length ?? 0;
  const [next] = readAssignments(classId)
    .filter(({ id, isDraft, counts }) => !isDraft && id !== assessmentId && counts.toGrade > 0)
    .sort((a, b) => b.assigned.localeCompare(a.assigned));
  return {
    line: [`${done} ${holds ? 'returned' : 'graded'}`, out && `${out} not handed in`].filter(Boolean).join(' · '),
    next: next ? { id: next.id, title: next.title } : null,
  };
}
