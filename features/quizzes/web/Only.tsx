import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import css from './Only.module.css';

/** Over a list of only some of the class: which, and the way back to everyone. */
export const Only = ({ words, onShowAll }: { readonly words: string; readonly onShowAll: () => void }) => (
  <p className={css['only']}>
    {words}
    <button type="button" className={css['link']} onClick={onShowAll}>
      <Icon name="opensList" />
      {LABELS.showAll}
    </button>
  </p>
);
