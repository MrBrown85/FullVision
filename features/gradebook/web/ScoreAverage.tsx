import { memo } from 'react';
import { readClassAverage } from '../../../data-api/overall.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { averageLines } from '../model/averageLines.ts';
import type { AverageProps } from './gridContext.ts';
import css from './ScoreAverage.module.css';

/** The Class Average of one assessment. */
export const ScoreAverage = memo(function ScoreAverage({ classId, column, at, left, isLit }: AverageProps) {
  const { text, level } = useDoor(() => readClassAverage(classId, column.assessment.id));
  return (
    <div
      role="gridcell"
      aria-colindex={at + 2}
      className={css['average']}
      style={{ left }}
      data-column={at}
      data-level={level}
      data-lit={isLit || undefined}
    >
      {averageLines(text).map(line => (
        <span key={line}>{line}</span>
      ))}
    </div>
  );
});
