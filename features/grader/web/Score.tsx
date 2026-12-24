import type { KeyboardEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { scoreLeft } from '../model/act.ts';
import type { GraderShown } from '../model/grader.ts';
import { LABELS } from '../model/labels.ts';
import css from './Score.module.css';
import type { Grading } from './useGrader.ts';

/** Tab goes on to the Overall Comment, over the Note for the Report between them. */
function toComment(event: KeyboardEvent<HTMLInputElement>): void {
  if (event.key !== 'Tab' || event.shiftKey) return;
  const comment = event.currentTarget.closest('[role="dialog"]')?.querySelector<HTMLElement>('footer textarea');
  if (!comment) return;
  event.preventDefault();
  // The dialog keeps Tab inside itself, and would go one on from here.
  event.stopPropagation();
  comment.focus();
}

/** The Score box, and what it comes to. */
export function Score(props: {
  readonly grading: Grading;
  readonly shown: GraderShown;
  readonly score: NonNullable<GraderShown['score']>;
}) {
  const { shown, score } = props;
  const { isLocked, startsOnScore } = shown;
  const box = useRef<HTMLInputElement>(null);
  const [first] = useState(startsOnScore);
  useEffect(() => {
    if (!first) return;
    box.current?.focus({ preventScroll: true });
    box.current?.select();
  }, [first]);
  return (
    <div className={css['card']}>
      <div className={css['about']}>
        <h3 className={css['name']}>{LABELS.score}</h3>
        <p className={css['hint']}>{LABELS.scoreHint}</p>
      </div>
      <div className={css['score']}>
        <input
          ref={box}
          {...props.grading.typed.boxOf('score', score.text, props.grading.saveTo(scoreLeft))}
          className={css['box']}
          data-keys="score"
          inputMode="decimal"
          autoComplete="off"
          aria-label={score.spoken}
          disabled={isLocked}
          onKeyDown={toComment}
        />
        <span className={css['outOf']}>/ {score.outOf}</span>
        <div className={css['comes']}>
          <span className={css['percent']}>{score.percent}</span>
          {score.factored && <span className={css['hint']}>{score.factored}</span>}
        </div>
      </div>
    </div>
  );
}
