import { LABELS } from '../../model/labels.ts';
import { Drawn } from '../Drawn.tsx';
import type { PassagePicked } from './usePassage.ts';
import css from './Writing.module.css';

/** Over the writing: the Comment button by the words selected, and the sentence a press would pin to. */
export const PickedWords = ({ passage: { float, lines, pinSelected } }: { readonly passage: PassagePicked }) => (
  <>
    {float && (
      <button
        type="button"
        className={css['float']}
        style={{ left: float.left, top: float.top }}
        aria-label={LABELS.commentOnWords}
        // The words stay selected for it.
        onPointerDown={event => event.preventDefault()}
        onMouseDown={event => event.preventDefault()}
        onClick={event => {
          event.stopPropagation();
          pinSelected();
        }}
      >
        <Drawn name="note" />
        {LABELS.comment}
      </button>
    )}
    {lines.map((line, at) => (
      <span key={at} className={css['picked']} style={{ ...line }} aria-hidden="true" />
    ))}
  </>
);
