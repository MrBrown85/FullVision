import type { ReactNode } from 'react';
import css from './AverageCell.module.css';
import type { AverageProps } from './gridContext.ts';

/** One Class Average, in either view: a button that opens the work's Class Results. */
export function AverageCell(
  props: AverageProps & {
    readonly className: string | undefined;
    readonly level: number;
    readonly children: ReactNode;
  },
) {
  const { column, at } = props;
  return (
    <div
      role="gridcell"
      aria-colindex={at + 2}
      className={`${css['cell']} ${props.className}`}
      style={{ left: props.left, width: column.width }}
      data-column={at}
      data-level={props.level}
      data-starts={column.startsGroup || undefined}
      data-lit={props.isLit || undefined}
    >
      <button
        type="button"
        className={css['button']}
        aria-label={`Class Results for ${column.assessment.title || 'this assessment'}`}
        aria-expanded={props.isOpen}
        tabIndex={props.isStop ? 0 : -1}
        data-average={at}
        onFocus={() => props.onStop(at)}
      >
        {props.children}
      </button>
    </div>
  );
}
