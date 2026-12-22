import { memo } from 'react';
import { readClassAverage } from '../../../data-api/overall.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { averageLines } from '../model/averageLines.ts';
import { AverageCell } from './AverageCell.tsx';
import type { AverageProps } from './gridContext.ts';
import css from './ScoreAverage.module.css';

/** The Class Average of one assessment. */
export const ScoreAverage = memo(function ScoreAverage(props: AverageProps) {
  const { text, level } = useDoor(() => readClassAverage(props.classId, props.column.assessment.id));
  return (
    <AverageCell {...props} className={css['average']} level={level}>
      {averageLines(text).map(line => (
        <span key={line}>{line}</span>
      ))}
    </AverageCell>
  );
});
