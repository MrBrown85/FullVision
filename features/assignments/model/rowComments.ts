// What is written under a row's levels: its comment, and on a group's row a line for one student alone. Which of them a box
// holds is what the Grader's holds (features/grader/model/members.ts).
import type { RowId, StudentId } from '../../../data-api/ids.ts';
import type { RowComment } from '../../../data-api/marking.ts';
import { readBoxes } from '../../../data-api/marking.ts';
import { readMark } from '../../../data-api/marks.ts';
import { LABELS } from './labels.ts';
import type { Reading } from './lines.ts';

export interface LineComment {
  readonly which: RowComment;
  readonly label: string;
  readonly spoken: string;
  readonly placeholder: string;
  readonly text: string;
  /** It prints under its row on the rubric, where a quarter sheet has room for only so much. */
  readonly isPrinted: boolean;
}

/** A line only one student sees, on their own sheet and page. */
export interface AloneLine {
  readonly studentId: StudentId;
  /** "Hannah", on the button that adds it. */
  readonly called: string;
  /** "A line for Hannah Lee alone". */
  readonly tip: string;
  /** "Hannah Only:", before its words. */
  readonly first: string;
  readonly comment: LineComment;
}

/** Whose row it is. each: graded for each student, where the box is their line of their own. */
export type Stands =
  | { readonly as: 'group'; readonly members: readonly StudentId[] }
  | { readonly as: 'each' }
  | { readonly as: 'student' };
export const ALONE: Stands = { as: 'student' };

const isSwapped = ({ marking }: Reading, { as }: Stands): boolean => as === 'each' && marking.kind !== 'singlePoint';

const wordsOn = ({ classId, assessmentId }: Reading, studentId: StudentId, rowId: RowId) =>
  readBoxes(classId, studentId, assessmentId).rows[rowId] ?? { comment: '', wentBeyond: '', own: '' };

export function commentsOf(
  reading: Reading,
  studentId: StudentId,
  { id: rowId, name }: { readonly id: RowId; readonly name: string },
  stands: Stands,
): readonly LineComment[] {
  const { marking, byCompetency } = reading;
  if (!marking.takesComments || (byCompetency && marking.kind !== 'competencies')) return [];
  const { comment, wentBeyond, own } = wordsOn(reading, studentId, rowId);
  const boxOf = (which: 'comment' | 'wentBeyond', label: string, text: string): LineComment => ({
    which,
    label,
    spoken: `${label}: ${name}`,
    placeholder: '',
    text,
    isPrinted: false,
  });
  if (marking.kind === 'singlePoint')
    return [boxOf('comment', LABELS.workOn, comment), boxOf('wentBeyond', LABELS.wentBeyond, wentBeyond)];
  const isOwn = isSwapped(reading, stands);
  return [
    {
      which: isOwn ? 'own' : 'comment',
      label: LABELS.comment,
      spoken: `Comment on ${name}`,
      placeholder: `Add a comment on ${name}`,
      text: isOwn ? own : comment,
      isPrinted: marking.kind !== 'competencies',
    },
  ];
}

/** On a group's row, a line for each member graded with it. On a student's own, one they already have. */
export function aloneOf(reading: Reading, studentId: StudentId, rowId: RowId, stands: Stands): readonly AloneLine[] {
  const { classId, assessmentId, marking, byCompetency, students } = reading;
  const isCompetency = marking.kind === 'competencies';
  // A competency's row takes no new one. What was a member's own there before the group's is still theirs to change.
  if (byCompetency || (isCompetency && stands.as !== 'group')) return [];
  const isEarlier = isSwapped(reading, stands);
  const mayAdd = stands.as === 'group' && marking.kind !== 'singlePoint' && !isCompetency;
  const isOpen = (id: StudentId) => !readMark({ classId, studentId: id, assessmentId }).locked;
  const who = stands.as === 'group' ? stands.members.filter(isOpen) : [studentId];
  return who.flatMap(id => {
    const { comment, own } = wordsOn(reading, id, rowId);
    const text = isEarlier ? comment : own;
    const student = students.find(each => each.id === id);
    if (!student || !(text || mayAdd)) return [];
    const { name, shortName } = student;
    const label = isEarlier ? LABELS.earlierComment : `${name} Only`;
    return {
      studentId: id,
      called: shortName,
      tip: `A line for ${name} alone`,
      first: isEarlier ? `${LABELS.earlierComment}:` : `${shortName} Only:`,
      comment: {
        which: isEarlier ? 'comment' : 'own',
        label,
        spoken: label,
        placeholder: `Only on ${shortName}’s sheet and page`,
        text,
        isPrinted: false,
      },
    };
  });
}
