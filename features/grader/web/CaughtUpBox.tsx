import { useState } from 'react';
import { Answers, Box, Foot } from '../../../ui/Box.tsx';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { caughtUp, runReturned } from '../model/caughtUp.ts';
import { LABELS } from '../model/labels.ts';
import css from './CaughtUpBox.module.css';
import type { Grading } from './useGrader.ts';

/** After the last student of a run: each piece with grades waiting, and returning them all at once. ← or Escape goes back to
    that student. */
export function CaughtUpBox({ grading }: { readonly grading: Grading }) {
  const { place, close, goOn } = grading;
  // As it is now: nothing changes under the box, and Return counts them again.
  const [{ pieces, returns, question }] = useState(() => caughtUp(place));
  const { box, ask } = useQuestion();
  const giveAll = async () => {
    if (!question || !(await ask(question))) return;
    runReturned(place);
    close();
  };
  const answer = (isYes: boolean) => {
    if (isYes && returns) giveAll().catch(reportError);
    else close();
  };
  return (
    <Box title={LABELS.caughtUp} keepsClicks onClose={goOn}>
      {/* oxlint-disable-next-line no-static-element-interactions -- ← is what ‹ does, and Escape does it too */}
      <div onKeyDown={({ key }) => key === 'ArrowLeft' && goOn()}>
        {pieces.length > 0 && (
          <ul className={css['pieces']}>
            {pieces.map(({ title, count }) => (
              <li key={title}>
                {title} <span>{count}</span>
              </li>
            ))}
          </ul>
        )}
        <Foot>
          {returns ? (
            <Answers yes={returns} no={LABELS.notYet} first="yes" onAnswer={answer} />
          ) : (
            <button
              type="button"
              className={css['done']}
              // oxlint-disable-next-line jsx-a11y/no-autofocus -- a box opens with the keyboard in it
              autoFocus
              onClick={close}
            >
              {LABELS.done}
            </button>
          )}
        </Foot>
      </div>
      {box}
    </Box>
  );
}
