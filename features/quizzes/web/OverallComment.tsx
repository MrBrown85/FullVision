import { useEffect, useEffectEvent, useId, useState } from 'react';
import type { Cell } from '../../../data-api/marks.ts';
import { readMark } from '../../../data-api/marks.ts';
import type { QuizStudent } from '../../../data-api/quizzes.ts';
import { typeComment } from '../../../data-api/typed.ts';
import { useDoor, useUnsaved } from '../../../data-api/useDoor.ts';
import { LABELS } from '../model/labels.ts';
import css from './OverallComment.module.css';
import type { Grading } from './useGrading.ts';

/** How long after the last key it saves, as in the Grader. */
const REST = 800;

/** What is typed stays as typed until the box is left. It is saved trimmed: at a rest, on leaving, and when the page goes
    without either. */
function useTyped(cell: Cell, act: Grading['act']) {
  const saved = useDoor(() => readMark(cell).comment);
  const [typed, setTyped] = useState<string | null>(null);
  const isUnsaved = typed !== null && typed.trim() !== saved;
  useUnsaved(`overall comment|${cell.studentId}`, isUnsaved);
  const save = () => {
    if (typed !== null && typed.trim() !== readMark(cell).comment)
      act(() => typeComment(cell, typed.trim())).catch(reportError);
  };
  const saveNow = useEffectEvent(save);
  useEffect(() => {
    if (typed === null) return undefined;
    const timer = setTimeout(() => saveNow(), REST);
    return () => clearTimeout(timer);
  }, [typed]);
  useEffect(() => {
    const gone = () => saveNow();
    // Before the outbox stops listening for this page's saves (shared/offline-queue.ts).
    window.addEventListener('pagehide', gone, { capture: true });
    return () => {
      window.removeEventListener('pagehide', gone, { capture: true });
      gone();
    };
  }, []);
  const leave = () => {
    save();
    setTyped(null);
  };
  return { text: typed ?? saved, setTyped, leave };
}

/** The one comment on the whole piece: the Grader's own, so either page shows what the other saved. */
export function OverallComment({ grading, student }: { readonly grading: Grading; readonly student: QuizStudent }) {
  const { classId, assessmentId, act } = grading;
  const { text, setTyped, leave } = useTyped({ classId, assessmentId, studentId: student.id }, act);
  const id = useId();
  return (
    <div className={css['comment']}>
      <label htmlFor={id}>{LABELS.overallComment}</label>
      <textarea
        id={id}
        rows={2}
        className={css['box']}
        placeholder={`Add an overall comment for ${student.first}`}
        value={text}
        onChange={({ target }) => setTyped(target.value)}
        onBlur={leave}
      />
    </div>
  );
}
