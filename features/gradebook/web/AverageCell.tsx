import { memo } from 'react';
import { readClassAverage, readRowAverage } from '../../../data-api/overall.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { averageLines } from '../model/averageLines.ts';
import css from './AverageCell.module.css';
import box from './cellBox.module.css';
import type { AverageProps } from './gridContext.ts';

/** One Class Average: a button that opens the work's Class Results. In Competencies it is one row's, on one line. */
export const AverageCell = memo(function AverageCell(props: AverageProps) {
  const { classId, column, at } = props;
  const { assessment, row } = column;
  const { text, level } = useDoor(() =>
    row && row.takes !== 'piece'
      ? readRowAverage(classId, assessment.id, row.rowId)
      : readClassAverage(classId, assessment.id),
  );
  const lines = row ? [text || '—'] : averageLines(text);
  return (
    <div
      role="gridcell"
      aria-colindex={at + 2}
      className={`${box['cell']} ${css['cell']} ${css[row ? 'row' : 'whole']}`}
      style={{ left: props.left, width: column.width }}
      data-column={at}
      data-level={level}
      data-starts={column.startsGroup || undefined}
      data-lit={props.isLit || undefined}
    >
      <button
        type="button"
        className={css['button']}
        aria-label={`Class Results for ${assessment.title || 'this assessment'}`}
        aria-expanded={props.isOpen}
        tabIndex={props.isStop ? 0 : -1}
        data-average={at}
        data-results={assessment.id}
        onFocus={() => props.onStop(at)}
      >
        <span className={css['average']}>
          {lines.map(line => (
            <span key={line}>{line}</span>
          ))}
        </span>
      </button>
    </div>
  );
});
