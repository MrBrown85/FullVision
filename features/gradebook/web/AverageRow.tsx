import { memo } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readClassAverage, readClassOverall } from '../../../data-api/overall.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { averageLines } from '../model/averageLines.ts';
import { COLUMN } from '../model/gridSize.ts';
import css from './AverageRow.module.css';
import { Grade } from './Grade.tsx';

/** The Class Average under every column: the whole class's, whatever the search or the filters leave. */
export const AverageRow = memo(function AverageRow(props: {
  readonly classId: ClassId;
  readonly assessments: readonly Assessment[];
  readonly columns: readonly number[];
  readonly row: number;
  readonly top: number;
  readonly height: number;
  readonly names: number;
  readonly lit: number | null;
}) {
  const overall = useDoor(() => readClassOverall(props.classId));
  return (
    <div
      role="row"
      aria-rowindex={props.row + 2}
      className={css['row']}
      style={{ top: props.top, height: props.height }}
    >
      <div role="rowheader" aria-colindex={1} data-average-name className={css['name']} style={{ width: props.names }}>
        Class Average
        <Grade grades={overall.text ? [overall] : []} word="" />
      </div>
      {props.columns.map(column => {
        const assessment = props.assessments[column];
        return (
          assessment && (
            <Average
              key={assessment.id}
              classId={props.classId}
              assessment={assessment}
              column={column}
              left={props.names + column * COLUMN}
              isLit={column === props.lit}
            />
          )
        );
      })}
    </div>
  );
});

const Average = memo(function Average(props: {
  readonly classId: ClassId;
  readonly assessment: Assessment;
  readonly column: number;
  readonly left: number;
  readonly isLit: boolean;
}) {
  const { text, level } = useDoor(() => readClassAverage(props.classId, props.assessment.id));
  return (
    <div
      role="gridcell"
      aria-colindex={props.column + 2}
      className={css['average']}
      style={{ left: props.left }}
      data-column={props.column}
      data-level={level}
      data-lit={props.isLit || undefined}
    >
      {averageLines(text).map(line => (
        <span key={line}>{line}</span>
      ))}
    </div>
  );
});
