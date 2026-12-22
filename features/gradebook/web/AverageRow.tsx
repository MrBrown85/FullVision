import type { ComponentType } from 'react';
import { memo } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { readClassOverall } from '../../../data-api/overall.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { GridColumn } from '../model/gridColumns.ts';
import css from './AverageRow.module.css';
import { Grade } from './Grade.tsx';
import type { AverageProps } from './gridContext.ts';

/** The Class Average under every column: the whole class's, whatever the search or the filters leave. */
export const AverageRow = memo(function AverageRow(props: {
  readonly classId: ClassId;
  readonly Average: ComponentType<AverageProps>;
  readonly columns: readonly GridColumn[];
  /** The columns to draw. */
  readonly drawn: readonly number[];
  readonly row: number;
  readonly top: number;
  readonly height: number;
  readonly isTall: boolean;
  readonly names: number;
  readonly lit: number | null;
}) {
  const { classId, Average } = props;
  const overall = useDoor(() => readClassOverall(classId));
  return (
    <div
      role="row"
      aria-rowindex={props.row + 2}
      className={css['row']}
      style={{ top: props.top, height: props.height }}
    >
      <div role="rowheader" aria-colindex={1} data-average-name className={css['name']} style={{ width: props.names }}>
        Class Average
        <Grade grades={overall.text ? [overall] : []} word="" isLarge={props.isTall} />
      </div>
      {props.drawn.map(at => {
        const column = props.columns[at];
        return (
          column && (
            <Average
              key={column.key}
              classId={classId}
              column={column}
              at={at}
              left={props.names + column.left}
              isLit={at === props.lit}
            />
          )
        );
      })}
    </div>
  );
});
