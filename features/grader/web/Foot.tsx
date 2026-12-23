import { useId } from 'react';
import { commentLeft } from '../model/act.ts';
import type { GraderShown } from '../model/grader.ts';
import { LABELS } from '../model/labels.ts';
import { Figures } from './Benchmark.tsx';
import css from './Foot.module.css';
import type { Grading } from './useGrader.ts';

interface Props {
  readonly grading: Grading;
  readonly shown: GraderShown;
}

/** The Overall Comment and the grade so far, always in view. */
export function Foot(props: Props) {
  const { cell, grade, benchmark } = props.shown;
  return (
    <footer className={css['foot']}>
      <Comment key={cell.studentId} {...props} />
      {grade && (
        <p className={css['grade']}>
          {LABELS.grade}
          <span role="status" data-tone={grade.tone} data-level={grade.level}>
            {grade.words}
          </span>
        </p>
      )}
      {benchmark && <Figures figures={benchmark.foot} />}
    </footer>
  );
}

function Comment({ grading, shown }: Props) {
  const { cell, comment } = shown;
  const id = useId();
  if (!comment) return null;
  const box = grading.typed.boxOf('comment', comment.text, text => commentLeft(cell, text), comment.savesAfter);
  return (
    <div>
      <label htmlFor={id} className={css['label']}>
        {LABELS.overallComment}
      </label>
      <div className={css['grows']} data-text={box.value}>
        <textarea
          {...box}
          id={id}
          rows={1}
          className={css['comment']}
          data-keys="comment"
          placeholder={comment.placeholder}
        />
      </div>
    </div>
  );
}
