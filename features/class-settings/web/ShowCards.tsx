import type { KeyboardEvent } from 'react';
import { useState } from 'react';
import { Box, Foot } from '../../../ui/Box.tsx';
import type { CardFor } from '../model/cards.ts';
import { LABELS } from '../model/labels.ts';
import { CardFace } from './CardFace.tsx';
import css from './CardFace.module.css';
import parts from './Parts.module.css';

/** The cards just made, large, one at a time, for a student beside the teacher to scan or type. */
export function ShowCards(props: {
  readonly cards: readonly CardFor[];
  readonly className: string;
  readonly site: string;
  readonly onClose: () => void;
}) {
  const { cards, className, site, onClose } = props;
  const [at, setAt] = useState(0);
  const [of, next] = [cards[at], cards[at + 1]];
  const onKeyDown = ({ key }: KeyboardEvent) => {
    if (key === 'ArrowRight' && next) setAt(at + 1);
    if (key === 'ArrowLeft' && at > 0) setAt(at - 1);
  };
  if (!of) return null;
  const count = cards.length > 1 && <span aria-live="polite">{`${at + 1} of ${cards.length}`}</span>;
  return (
    <Box title={`${of.student.name}’s Card`} wide={720} head={count} onClose={onClose}>
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the arrows turn the cards from any button */}
      <div onKeyDown={onKeyDown}>
        <div className={css['shown']}>
          <CardFace of={of} className={className} site={site} />
        </div>
        <Foot>
          {at > 0 && (
            <button type="button" className={parts['outline']} onClick={() => setAt(at - 1)}>
              {LABELS.back}
            </button>
          )}
          <button type="button" className={parts[next ? 'outline' : 'main']} onClick={onClose}>
            {LABELS.done}
          </button>
          {next && (
            // oxlint-disable-next-line jsx-a11y/no-autofocus -- Enter goes on to the next card
            <button type="button" className={parts['main']} autoFocus onClick={() => setAt(at + 1)}>
              Next: {next.student.name}
            </button>
          )}
        </Foot>
      </div>
    </Box>
  );
}
