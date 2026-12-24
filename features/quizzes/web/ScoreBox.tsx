import type { QuizScores, QuizStudent } from '../../../data-api/quizzes.ts';
import { pointsProblem } from '../../../data-api/marks.ts';
import { typePoints } from '../../../data-api/typed.ts';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { LABELS } from '../model/labels.ts';
import css from './ScoreBox.module.css';
import { TypedBox } from './TypedBox.tsx';
import type { Grading } from './useGrading.ts';

/** The one Score of a quiz scored by points: dashed until it is confirmed, or typed. Confirm and Update leave one typed
    here alone. */
export function ScoreBox(props: {
  readonly grading: Grading;
  readonly student: QuizStudent;
  readonly score: QuizScores;
}) {
  const { grading, student, score } = props;
  const { classId, assessmentId, act, say } = grading;
  const shown = score.saved ?? score.suggested;
  const cell = { classId, assessmentId, studentId: student.id };
  const save = (typed: string) => {
    const text = typed.trim().replace(',', '.');
    const points = text ? Number(text) : null;
    if (points !== null && !Number.isFinite(points)) return; // words put the old score back
    const problem = points === null ? '' : pointsProblem(cell, points);
    if (problem) say(problem);
    else act(() => typePoints(cell, points)).catch(reportError);
  };
  const says = score.saved ? undefined : SHARED.suggested;
  return (
    <span className={css['score']}>
      <TypedBox
        className={css['box']}
        label={`${LABELS.score} for ${student.name}${shown && says ? `, ${says}` : ''}`}
        text={shown?.score ?? ''}
        isDashed={!score.saved}
        onSave={save}
      />
      {shown && (
        <>
          <span>/ {shown.outOf}</span>
          <span>{shown.percent}</span>
        </>
      )}
    </span>
  );
}
