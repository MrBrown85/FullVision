import { memo } from 'react';
import { readClassAverage, readRowAverage } from '../../../data-api/overall.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { AverageCell } from './AverageCell.tsx';
import type { AverageProps } from './gridContext.ts';
import css from './RowAverage.module.css';

/** The Class Average of one competency or criterion, or of work with one score. */
export const RowAverage = memo(function RowAverage(props: AverageProps) {
  const { classId } = props;
  const { assessment, row } = props.column;
  const { text, level } = useDoor(() =>
    row && row.takes !== 'piece'
      ? readRowAverage(classId, assessment.id, row.rowId)
      : readClassAverage(classId, assessment.id),
  );
  return (
    <AverageCell {...props} className={css['average']} level={level}>
      {text || '—'}
    </AverageCell>
  );
});
