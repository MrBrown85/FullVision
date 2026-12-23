import type { ReactNode } from 'react';
import { readNewestFirst, setNewestFirst } from '../../../data-api/gradebook.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { RowOrder } from '../model/rowOrder.ts';
import { nextNameOrder, nextOverallOrder, overallTip, studentButton } from '../model/rowOrder.ts';
import { LABELS } from '../model/labels.ts';
import css from './Corner.module.css';

/** Over the names: Newest First, and the two ways to sort the rows. */
export function Corner(props: {
  readonly order: RowOrder;
  readonly onOrder: (order: RowOrder) => void;
  /** A view's own choice, under Newest First. */
  readonly children?: ReactNode;
}) {
  const { order, onOrder } = props;
  const newestFirst = useDoor(readNewestFirst);
  const student = studentButton(order);
  return (
    <>
      <div className={css['tools']}>
        <button
          type="button"
          className={css['newest']}
          aria-pressed={newestFirst}
          title={LABELS.newestFirstTip}
          onClick={() => setNewestFirst(!newestFirst)}
        >
          {LABELS.newestFirst}
        </button>
        {props.children}
      </div>
      <div className={css['sorts']}>
        <button type="button" className={css['sort']} title={student.tip} onClick={() => onOrder(nextNameOrder(order))}>
          {LABELS.student}
          {student.order && <span className={css['order']}>{student.order}</span>}
        </button>
        <button
          type="button"
          className={css['sort']}
          title={overallTip(order)}
          onClick={() => onOrder(nextOverallOrder(order))}
        >
          {LABELS.overall}
          {order === 'overallLow' && <span className={css['arrow']}>▲</span>}
          {order === 'overallHigh' && <span className={css['arrow']}>▼</span>}
        </button>
      </div>
    </>
  );
}
