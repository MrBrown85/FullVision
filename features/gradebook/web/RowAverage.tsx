import { memo } from 'react';
import { readClassAverage, readRowAverage } from '../../../data-api/overall.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { AverageProps } from './gridContext.ts';
import css from './RowAverage.module.css';

/** The Class Average of one competency or criterion, or of work with one score. */
export const RowAverage = memo(function RowAverage({ classId, column, at, left, isLit }: AverageProps) {
  const { assessment, row } = column;
  const { text, level } = useDoor(() =>
    row && row.takes !== 'piece'
      ? readRowAverage(classId, assessment.id, row.rowId)
      : readClassAverage(classId, assessment.id),
  );
  return (
    <div
      role="gridcell"
      aria-colindex={at + 2}
      className={css['average']}
      style={{ left, width: column.width }}
      data-column={at}
      data-level={level}
      data-starts={column.startsGroup || undefined}
      data-lit={isLit || undefined}
    >
      {text || '—'}
    </div>
  );
});
