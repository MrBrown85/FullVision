// What the teacher gave and wrote on one student's piece of work, as the student reads it in Your Feedback: the Overall
// Comment, then each criterion of its rubric, or each competency, with its level and the comment on it.
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { nearestScoreLevel, nearestScoreLevelName, roundLevel, rubricCriterionLevel } from '../shared/calc.ts';
import { isPointsScored, rubricCriterionScoreKeys, scoreLevelText } from '../shared/constants.ts';
import { getTagById } from '../shared/data-learning-map.ts';
import {
  getRubricCriterionBeyond,
  getRubricCriterionComment,
  getRubricCriterionOwn,
  getScoreComment,
  getTagComment,
} from '../shared/data-report-notes.ts';
import { getRubricById } from '../shared/data-rubrics.ts';
import { getAssignmentStatus } from '../shared/data-scoring.ts';
import { getScores } from '../shared/data-shape-upgrades.ts';
import { RubricScale } from '../shared/rubric-scale.ts';
import { pieceOf } from './piece.ts';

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

const NONE: PieceFeedback = { comment: '', isSinglePoint: false, rows: [] };

/** A score of one of the rubric's own levels, then what it counts as. */
function criterionScore(rubric: Fields, value: number, given: Fields): string {
  const counts = textOf(nearestScoreLevelName(value));
  if (!RubricScale.has(rubric)) return counts;
  return `${textOf(RubricScale.label(rubric, RubricScale.fromStored(rubric, given['score'], given['mod'])))} · ${counts}`;
}

function onRubric(classId: ClassId, studentId: StudentId, piece: Fields, rubric: Fields): readonly FeedbackRow[] {
  const id = textOf(piece['id']);
  const isSinglePoint = rubric['style'] === 'single_point';
  const scores = listOf(fieldsOf(getScores(classId))[studentId]).map(fieldsOf);
  return listOf(rubric['criteria']).map(row => {
    const criterion = fieldsOf(row);
    const value = numberOf(rubricCriterionLevel(classId, studentId, piece, criterion));
    const keys = listOf(rubricCriterionScoreKeys(criterion));
    const given = scores.find(each => each['assessmentId'] === id && keys.includes(each['tagId']));
    // On group work the line for this student alone comes after the group's.
    const words = [
      getRubricCriterionComment(classId, studentId, id, criterion),
      getRubricCriterionOwn(classId, studentId, id, criterion),
    ];
    return {
      name: textOf(criterion['name']),
      score: value === null ? '' : criterionScore(rubric, value, fieldsOf(given)),
      level: value === null ? 0 : nearestScoreLevel(value).level,
      comment: words.map(textOf).filter(Boolean).join(' '),
      beyond: isSinglePoint ? textOf(getRubricCriterionBeyond(classId, studentId, id, criterion)) : '',
    };
  });
}

function onCompetencies(classId: ClassId, studentId: StudentId, piece: Fields): readonly FeedbackRow[] {
  const id = textOf(piece['id']);
  const scores = listOf(fieldsOf(getScores(classId))[studentId]).map(fieldsOf);
  const lines = listOf(piece['tagIds']).map(textOf);
  const rows = lines.map(lineId => {
    const given = scores.find(each => each['assessmentId'] === id && each['tagId'] === lineId);
    const score = numberOf(given?.['score']) ?? 0;
    const { label, text } = fieldsOf(getTagById(classId, lineId));
    return {
      name: textOf(label) || textOf(text),
      score: score > 0 ? scoreLevelText(roundLevel(score), given?.['mod']) : '',
      level: score > 0 ? roundLevel(score) : 0,
      comment: textOf(getTagComment(classId, studentId, id, lineId)),
      beyond: '',
    };
  });
  // One competency with a level and no comment says only what the work's own score says.
  return lines.length < 2 && !rows.some(({ comment }) => comment) ? [] : rows;
}

/** Nothing for Missing and Excused work, even when a comment was saved. */
export const readPieceFeedback = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): PieceFeedback => {
    const piece = pieceOf(classId, assessmentId);
    const status = textOf(getAssignmentStatus(classId, studentId, assessmentId));
    if (!piece || status === 'NS' || status === 'EXC') return NONE;
    const isPoints = isPointsScored(piece);
    const rubricId = textOf(piece['rubricId'] || piece['rubric_id']);
    const rubric = !isPoints && rubricId ? fieldsOf(getRubricById(classId, rubricId)) : {};
    const rows = rubric['id']
      ? onRubric(classId, studentId, piece, rubric)
      : isPoints
        ? []
        : onCompetencies(classId, studentId, piece);
    return {
      comment: textOf(getScoreComment(classId, studentId, assessmentId)),
      isSinglePoint: rubric['style'] === 'single_point',
      rows: rows.filter(({ name, score, comment, beyond }) => name && (score || comment || beyond)),
    };
  },
);
