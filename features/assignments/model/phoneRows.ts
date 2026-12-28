// The rows of the iPhone grader's card: the lines an open card on the Assignments page grades (lines.ts), said in what fits
// on a phone. On work split between a group and each student, the group's rows come first and then each student's.
import type { Block } from '../../../data-api/blocks.ts';
import { readClassChoice } from '../../../data-api/dashboardChoices.ts';
import { readGiven } from '../../../data-api/grading.ts';
import type { AssessmentId, CheckId, ClassId, RowId, StudentId } from '../../../data-api/ids.ts';
import { readMarking } from '../../../data-api/marking.ts';
import type { RowComment } from '../../../data-api/marking.ts';
import { readMark } from '../../../data-api/marks.ts';
import { readStudents } from '../../../data-api/students.ts';
import { LABELS } from './labels.ts';
import type { Line, Row } from './lines.ts';

interface PhoneLevel {
  /** What picks it (phoneLevelPicked). */
  readonly key: number;
  /** "PRF+", or a rubric's own level by its number. */
  readonly code: string;
  readonly level: number;
  readonly isOn: boolean;
  readonly spoken: string;
}

interface PhoneSign {
  readonly sign: -1 | 1;
  readonly isOn: boolean;
  readonly isOff: boolean;
  readonly spoken: string;
}

interface PhoneCheck {
  readonly id: CheckId;
  readonly words: string;
  readonly isTicked: boolean;
}

/** What a level looks like, or the boxes under it. */
interface PhoneLevelWords {
  readonly name: string;
  readonly level: number;
  readonly words: string;
  readonly checks: readonly PhoneCheck[];
}

interface PhoneAdvice {
  readonly level: number;
  /** "Suggested: Proficient" */
  readonly words: string;
  readonly hint: string;
  readonly ticked: number;
}

/** A line for one student alone, on a group's row or on their own. */
interface PhoneOwnLine {
  readonly studentId: StudentId;
  readonly called: string;
  readonly label: string;
  readonly which: RowComment;
  readonly text: string;
}

interface PhoneRowComment {
  readonly which: RowComment;
  readonly label: string;
  readonly text: string;
  /** The last one written on this criterion on this phone, to use again. '' for none. */
  readonly last: string;
}

/** A member who can be graded on their own on a group's row. */
interface PhoneApart {
  readonly studentId: StudentId;
  readonly label: string;
}

interface PhoneRow {
  readonly rowId: RowId;
  /** Whose mark it shows and saves. */
  readonly studentId: StudentId;
  readonly name: string;
  readonly isLocked: boolean;
  readonly isMixed: boolean;
  readonly levels: readonly PhoneLevel[];
  readonly signs: readonly PhoneSign[];
  /** A rubric's own level, in words. '' on the four, whose buttons say so. */
  readonly chosen: string;
  /** Null with no boxes to tick. */
  readonly advice: PhoneAdvice | null;
  readonly words: readonly PhoneLevelWords[];
  /** Null on a competency. */
  readonly comment: PhoneRowComment | null;
  readonly alone: readonly PhoneOwnLine[];
  /** Holding a level says what it means. A criterion's words are under its name. */
  readonly isCompetency: boolean;
  readonly apart: readonly PhoneApart[];
  /** "Back to Group Grade on Roles". '' where it isn't offered. */
  readonly back: string;
}

export interface PhonePart {
  /** "The Group", or a member's name. '' where the rows are all of one kind. */
  readonly name: string;
  readonly studentId: StudentId;
  /** "Developing (1.7)": a member's own grade. '' for the rest. */
  readonly grade: string;
  readonly level: number;
  readonly rows: readonly PhoneRow[];
}

const SIGNS = { minus: '−', plus: '+' } as const;

function levelsOf(line: Line): readonly PhoneLevel[] {
  const sign = line.signs?.plus.isOn ? SIGNS.plus : line.signs?.minus.isOn ? SIGNS.minus : '';
  return line.levels.map(({ key, name, short, number, level, isChosen }) => ({
    key,
    code: number || `${short}${isChosen ? sign : ''}`,
    level,
    isOn: isChosen,
    spoken: [number, name, isChosen ? sign : ''].filter(Boolean).join(' '),
  }));
}

const signsOf = ({ signs }: Line): readonly PhoneSign[] =>
  signs
    ? ([[-1, signs.minus] as const, [1, signs.plus] as const] as const).map(([sign, { label, isOn, isOff }]) => ({
        sign,
        isOn,
        isOff,
        spoken: label,
      }))
    : [];

const chosenOf = ({ levels }: Line): string => {
  const at = levels.find(({ isChosen }) => isChosen);
  return at?.number ? `${at.number} ${at.name}` : '';
};

/** The words under each level, or with boxes to tick, the levels that have some. */
const wordsOf = ({ levels, ticked }: Line): readonly PhoneLevelWords[] =>
  levels
    .map(({ name, level, words, checks }) => ({ name, level, words: words.trim(), checks }))
    .filter(({ words, checks }) => (ticked === null ? words : checks.length));

/** The last comment written on each criterion on this phone, the newest first: "criterion words", a line each. */
export const lastWritten = (classId: ClassId): readonly (readonly [string, string])[] =>
  readClassChoice('last-comments', classId)
    .split('\n')
    .flatMap(line => {
      const [id, words] = line.split(' ');
      return id && words ? [[id, decodeURIComponent(words)] as const] : [];
    });

function rowOf(classId: ClassId, row: Row, line: Line, isCriterion: boolean): PhoneRow {
  const [box] = line.comments;
  return {
    rowId: row.rowId,
    studentId: line.studentId,
    name: row.name,
    isLocked: line.isLocked,
    isMixed: line.isMixed,
    levels: levelsOf(line),
    signs: signsOf(line),
    chosen: chosenOf(line),
    advice: line.advice && { ...line.advice, ticked: line.ticked ?? 0 },
    words: wordsOf(line),
    comment:
      isCriterion && box
        ? {
            which: box.which,
            label: box.spoken,
            text: box.text,
            last: lastWritten(classId).find(([id]) => id === row.rowId)?.[1] ?? '',
          }
        : null,
    alone: isCriterion
      ? line.alone.map(({ studentId, called, comment: { label, which, text } }) => ({
          studentId,
          called,
          label,
          which,
          text,
        }))
      : [],
    isCompetency: !isCriterion,
    apart: [],
    back: '',
  };
}

/** A member's own grade on the piece, with Missing or Excused before it. */
function gradeOf(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId) {
  const given = readGiven(classId, studentId, assessmentId);
  const { status } = readMark({ classId, studentId, assessmentId });
  const over = status === 'missing' || status === 'excused' ? LABELS[status] : '';
  return { grade: [over, given?.words].filter(Boolean).join(' · '), level: over ? 0 : (given?.level ?? 0) };
}

/** `rows`: the block's, in order. */
export function partsOf(
  classId: ClassId,
  assessmentId: AssessmentId,
  block: Block,
  rows: readonly Row[],
  byCompetency: boolean,
): readonly PhonePart[] {
  const isCriterion = !byCompetency && readMarking(classId, assessmentId)?.kind !== 'competencies';
  const none = { grade: '', level: 0 };
  const shared = rows.flatMap(row => (row.line ? { row, line: row.line } : []));
  if (rows.every(({ own, isForEach }) => !own.length && !isForEach)) {
    const all = shared.map(({ row, line }) => rowOf(classId, row, line, isCriterion));
    return [{ name: '', studentId: block.studentId, ...none, rows: all }];
  }
  const students = readStudents(classId, 'lastName');
  const nameOf = (id: StudentId) => students.find(student => student.id === id)?.name ?? '';
  const group = shared.map(({ row, line }) => ({
    ...rowOf(classId, row, line, isCriterion),
    apart: block.graded
      .filter(id => !row.own.some(own => own.studentId === id))
      .map(id => ({ studentId: id, label: `Grade ${nameOf(id)} Separately on ${row.name}` })),
  }));
  const members = block.graded.map(studentId => ({
    name: nameOf(studentId),
    studentId,
    ...gradeOf(classId, assessmentId, studentId),
    rows: rows.flatMap(row => {
      const line = row.own.find(own => own.studentId === studentId);
      if (!line) return [];
      const back = row.isForEach ? '' : `${LABELS.backToGroup} on ${row.name}`;
      return { ...rowOf(classId, row, line, isCriterion), back };
    }),
  }));
  const theGroup = group.length ? [{ name: 'The Group', studentId: block.studentId, ...none, rows: group }] : [];
  return [...theGroup, ...members.filter(member => member.rows.length)];
}
