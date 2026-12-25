import { Icon } from '../../../ui/Icon.tsx';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import css from './Bar.module.css';

/** What was just done, in the card, with its Undo while there is one. */
export const Done = ({ words, onUndo }: { readonly words: string; readonly onUndo?: () => void }) => (
  <div role="status" className={css['done']}>
    <span>{words}</span>
    {onUndo && (
      <button type="button" className={css['undo']} data-undo onClick={onUndo}>
        <Icon name="undo" />
        {SHARED.undo}
      </button>
    )}
  </div>
);
