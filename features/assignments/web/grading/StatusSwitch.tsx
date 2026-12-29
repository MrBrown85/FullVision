import type { Cell, Status } from '../../../../data-api/marks.ts';
import { isRepeatPress } from '../../../../ui/isRepeatPress.ts';
import { statusPicked } from '../../model/act.ts';
import { LABELS as SHARED } from '../../../../ui/labels.ts';
import { useSlide } from '../../../../ui/useSlide.ts';
import { usePage } from '../pageContext.ts';
import css from './StatusSwitch.module.css';

const STATUSES = ['missing', 'excused', 'late'] as const;

/** Missing, Excused and Late, one at a time. The same one again takes it off. */
export function StatusSwitch(props: { readonly cell: Cell; readonly status: Status | null; readonly label: string }) {
  const { tell } = usePage();
  const { pill, hold } = useSlide(props.status ?? '', props.label);
  return (
    <div className={css['switch']} role="group" aria-label={props.label}>
      {STATUSES.map(status => (
        <button
          key={status}
          type="button"
          className={css['choice']}
          data-status={status}
          aria-pressed={props.status === status}
          // The row is drawn again.
          onClick={event => !isRepeatPress(event) && (hold(), tell(statusPicked(props.cell, status)))}
        >
          {props.status === status && <span ref={pill} className={css['pill']} />}
          <span className={css['words']}>{SHARED[status]}</span>
        </button>
      ))}
    </div>
  );
}
