import { Button } from 'react-aria-components';
import type { DraftsLeftOut } from '../../../data-api/rubricPrints.ts';
import { Box } from '../../../ui/Box.tsx';
import { LABELS } from '../model/labels.ts';
import { draftsTitle } from '../model/words.ts';
import css from './Drafts.module.css';

export type DraftsAnswer = 'return' | 'without' | 'cancel';

/** Before a handout leaves drafts out. A Return can't be undone, so the keyboard starts on Cancel. */
export function Drafts(props: {
  readonly drafts: DraftsLeftOut;
  /** The work's. */
  readonly title: string;
  readonly onAnswer: (answer: DraftsAnswer) => void;
}) {
  const { drafts, onAnswer } = props;
  const button = (words: string, look: 'main' | 'plain', answer: DraftsAnswer) => (
    <Button
      className={css[look] ?? ''}
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- a box opens with the keyboard in it
      autoFocus={answer === 'cancel'}
      onPress={() => onAnswer(answer)}
    >
      {words}
    </Button>
  );
  return (
    <Box title={draftsTitle(drafts)} onClose={() => onAnswer('cancel')}>
      <p>
        <b>{props.title}</b>
      </p>
      <p>{drafts.who}</p>
      <p className={css['why']}>{LABELS.whyDrafts}</p>
      <div className={css['answers']}>
        {button(LABELS.returnFirst, 'main', 'return')}
        {button(LABELS.printWithout, 'plain', 'without')}
        {button(LABELS.cancel, 'plain', 'cancel')}
      </div>
    </Box>
  );
}
