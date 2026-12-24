import { LABELS } from '../features/observations/model/labels.ts';
import type { LastObserved } from '../features/observations/model/roster.ts';
import css from './LastObserved.module.css';

/** Over the names: how many have not been observed for three weeks. Pressed, only they are listed. */
export const Overdue = (props: { readonly overdue: number; readonly isOnly: boolean; readonly toggle: () => void }) =>
  props.overdue > 0 && (
    <button type="button" className={css['overdue']} aria-pressed={props.isOnly} onClick={props.toggle}>
      <span className={css['name']}>{LABELS.notObserved}</span>
      {props.overdue}
    </button>
  );

/** Beside a name: how long since the student was last observed. */
export const Days = ({ text, tip, isOverdue }: Partial<LastObserved>) =>
  text && (
    <span className={css['days']} data-overdue={isOverdue || undefined} title={tip}>
      {text}
    </span>
  );
