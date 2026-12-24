import { Button } from 'react-aria-components';
import type { DraftsLeftOut } from '../../../data-api/reportPrint.ts';
import { Box } from '../../../ui/Box.tsx';
import { LABELS, WORDS } from '../model/labels.ts';
import { draftsTitle } from '../model/printing.ts';
import css from './DraftsQuestion.module.css';

export type DraftsAnswer = 'return' | 'without' | 'cancel';

/** Asked before a report goes to a family without a grade the teacher hasn't returned yet. */
export function DraftsQuestion(props: {
  readonly drafts: DraftsLeftOut;
  readonly onAnswer: (answer: DraftsAnswer) => void;
}) {
  const { drafts, onAnswer } = props;
  const button = (name: string, answer: DraftsAnswer, look: string) => (
    <Button
      className={css[look] ?? ''}
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- a Return can't be undone, so the keyboard starts on Cancel
      autoFocus={answer === 'cancel'}
      onPress={() => onAnswer(answer)}
    >
      {name}
    </Button>
  );
  return (
    <Box title={draftsTitle(drafts.count)} onClose={() => onAnswer('cancel')}>
      <ul className={css['pieces']} aria-label={LABELS.drafts}>
        {drafts.pieces.map(({ assessmentId, title, who }) => (
          <li key={assessmentId}>
            <b>{title}</b>
            <span>{who}</span>
          </li>
        ))}
      </ul>
      <p className={css['why']}>{WORDS.whyDrafts}</p>
      <div className={css['answers']}>
        {button(WORDS.returnThenPrint, 'return', 'give')}
        {button(LABELS.printWithoutThem, 'without', 'without')}
        {button(LABELS.cancel, 'cancel', 'cancel')}
      </div>
    </Box>
  );
}
