// What a student said about their returned feedback: whether it makes sense, what they asked and were answered, and what
// they plan to do. Only while the class has Reflect on Feedback on.
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, numberOf, oneOf, textOf } from './check.ts';
import type { Shown } from './grades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import { readAssessments } from './assessments.ts';
import './layer.ts';
import { assessmentCellValue, roundLevel } from '../shared/calc.ts';
import {
  getQuestionsWaiting,
  getReflectOnFeedback,
  getStudentLastPlan,
  getStudentReflections,
} from '../shared/data-reflect.ts';
import { GradeState } from '../shared/grade-state.ts';
import { pieceOf } from './piece.ts';

/** A question, and the teacher's answer to it. */
interface Asked {
  readonly words: string;
  /** '' while it waits. */
  readonly answer: string;
  readonly answeredAt: string;
}

interface Planned {
  readonly words: string;
  /** Work has come in since, which could show it. */
  readonly isShown: boolean;
  /** Whether they did it there. Null when they didn't say. */
  readonly followed: 'yes' | 'partly' | 'no' | null;
}

export interface FeedbackSaid {
  readonly assessmentId: AssessmentId;
  readonly title: string;
  /** Null with none. */
  readonly grade: Shown | null;
  readonly at: string;
  readonly makesSense: boolean;
  readonly question: Asked | null;
  /** After the answer: it makes sense now, or another question. */
  readonly makesSenseNow: boolean;
  readonly followUp: Asked | null;
  readonly plan: Planned | null;
  readonly proudOf: string;
}

export interface FeedbackSaids {
  /** The newest first. */
  readonly said: readonly FeedbackSaid[];
  readonly returned: number;
  readonly waiting: number;
  /** Their newest plan, and the piece it came from. */
  readonly workingOn: { readonly plan: string; readonly assessmentId: AssessmentId; readonly at: string } | null;
}

function gradeOf(classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Shown | null {
  const piece = pieceOf(classId, assessmentId);
  const cell = fieldsOf(piece && assessmentCellValue(classId, studentId, piece));
  if (!piece || cell['kind'] === 'none') return null;
  const level = numberOf(cell['level']) ?? 0;
  return { text: textOf(cell['text']), level: level > 0 ? roundLevel(level) : 0 };
}

const askedIn = (row: Fields, question: string, answer: string, at: string): Asked | null =>
  textOf(row[question])
    ? { words: textOf(row[question]), answer: textOf(row[answer]), answeredAt: textOf(row[at]) }
    : null;

function planIn(row: Fields): Planned | null {
  if (!textOf(row['plan'])) return null;
  const followed = oneOf(fieldsOf(row['next'])['followed_plan'], ['yes', 'partly', 'no']);
  return { words: textOf(row['plan']), isShown: Boolean(row['next']), followed };
}

/** Null while the class has it off. */
export const readFeedbackSaid = kept((classId: ClassId, studentId: StudentId): FeedbackSaids | null => {
  if (!getReflectOnFeedback(classId)) return null;
  const pieces = readAssessments(classId);
  const titles = new Map<string, string>(pieces.map(({ id, title }) => [id, title || 'Untitled']));
  const plan = fieldsOf(getStudentLastPlan(classId, studentId));
  const rows = getStudentReflections(classId, studentId).map(fieldsOf);
  return {
    said: rows.flatMap(row => {
      const title = titles.get(textOf(row['assessment_id']));
      if (title === undefined) return [];
      const assessmentId = toAssessmentId(row['assessment_id']);
      return {
        assessmentId,
        title,
        grade: gradeOf(classId, studentId, assessmentId),
        at: textOf(row['sent_at']),
        makesSense: row['makes_sense'] === 'yes',
        question: askedIn(row, 'question', 'answer', 'answered_at'),
        makesSenseNow: row['sense_now'] === 'yes',
        followUp: askedIn(row, 'follow_up', 'follow_up_answer', 'follow_up_answered_at'),
        plan: planIn(row),
        proudOf: textOf(row['went_well']),
      };
    }),
    returned: pieces.filter(({ id }) => GradeState.stateOf(classId, studentId, id) === GradeState.RETURNED).length,
    waiting: getQuestionsWaiting(classId, studentId).length,
    workingOn: titles.has(textOf(plan['assessment_id']))
      ? {
          plan: textOf(plan['plan']),
          assessmentId: toAssessmentId(plan['assessment_id']),
          at: textOf(plan['sent_at']),
        }
      : null,
  };
});
