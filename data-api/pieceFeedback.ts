// What the teacher gave and wrote on one student's piece of work, as the student reads it in Your Feedback: the Overall
// Comment, then each criterion of its rubric, or each competency, with its level and the comment on it.
import type { Held } from '../layer/change.ts';
import { levelOnRow } from '../layer/grades/cell.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import { hasPoints } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { isOut } from '../layer/grades/piece.ts';
import { stepNearest } from '../layer/grades/scale.ts';
import { stepName } from '../layer/grades/words.ts';
import { text } from '../layer/reads.ts';
import { RubricScale } from '../shared/rubric-scale.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import type { WorkRubric } from './rubricOf.ts';
import { rubricOf } from './rubricOf.ts';
import { markOn } from './separate.ts';
import { commentsOn } from './sheetMarks.ts';

interface FeedbackRow {
  readonly name: string;
  /** "Proficient +", and before it the score on a rubric with its own levels: "5 · Proficient +". '' for none. */
  readonly score: string;
  readonly level: number;
  /** On a Single-Point Rubric this is what to work on. */
  readonly comment: string;
  /** What went beyond, on a Single-Point Rubric. */
  readonly beyond: string;
}

export interface PieceFeedback {
  readonly comment: string;
  readonly isSinglePoint: boolean;
  readonly rows: readonly FeedbackRow[];
}

interface Mark {
  readonly grades: Grades;
  readonly student: StudentId;
  readonly piece: Piece;
  readonly parts: readonly Held[];
}

/** A score of one of the rubric's own levels, then what it counts as. */
function scoreOn({ grades, student, piece }: Mark, rubric: WorkRubric, key: string, value: number): string {
  const counts = stepName(value);
  const given = grades.mark(student, piece).levels.get(key);
  if (!RubricScale.has(rubric) || !given) return counts;
  return `${RubricScale.label(rubric, RubricScale.fromStored(rubric, given.level, given.kept))} · ${counts}`;
}

function onRubric(mark: Mark, rubric: WorkRubric): PieceFeedback['rows'] {
  const { grades, student, piece, parts } = mark;
  return rubric.rows.map(({ id, name }) => {
    const value = levelOnRow(grades, student, piece, id);
    const { comment, beyond } = commentsOn(parts, id);
    return {
      name,
      score: value === null ? '' : scoreOn(mark, rubric, id, value),
      level: value ? stepNearest(value).level : 0,
      comment,
      beyond: rubric.style === 'single_point' ? beyond : '',
    };
  });
}

function onCompetencies(classId: ClassId, { grades, student, piece, parts }: Mark): PieceFeedback['rows'] {
  const { levels } = grades.mark(student, piece);
  const rows = piece.competencies.map(id => {
    const its = layer().things.read(classId, 'competency', id);
    const given = levels.get(id);
    return {
      name: its?.name || (its?.words ?? ''),
      score: given ? stepName(given.value) : '',
      level: given?.level ?? 0,
      comment: commentsOn(parts, id).comment,
      beyond: '',
    };
  });
  // One competency with a level and no comment says only what the work's own score says.
  return rows.length < 2 && !rows.some(({ comment }) => comment) ? [] : rows;
}

function rowsOf(classId: ClassId, mark: Mark, rubric: WorkRubric | null): PieceFeedback['rows'] {
  if (rubric) return onRubric(mark, rubric);
  return hasPoints(mark.piece) ? [] : onCompetencies(classId, mark);
}

/** Nothing for Missing and Excused work, even when a comment was saved. */
export const readPieceFeedback = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): PieceFeedback => {
    const grades = classGrades(classId);
    const piece = grades?.of.work.find(({ id, isDraft }) => id === assessmentId && !isDraft);
    if (!grades || !piece || isOut(grades.mark(studentId, piece)))
      return { comment: '', isSinglePoint: false, rows: [] };
    const parts = Object.values(markOn({ classId, studentId, assessmentId }).parts);
    const rubric = hasPoints(piece) ? null : rubricOf(classId, assessmentId);
    const rows = rowsOf(classId, { grades, student: studentId, piece, parts }, rubric);
    return {
      comment: text(parts.find(({ part }) => part === 'comment')?.put),
      isSinglePoint: rubric?.style === 'single_point',
      rows: rows.filter(({ name, score, comment, beyond }) => name && (score || comment || beyond)),
    };
  },
);
