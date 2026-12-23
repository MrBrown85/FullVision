import type { ComponentType, MouseEvent } from 'react';
import { memo } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { readClassOverall } from '../../../data-api/overall.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { GridColumn } from '../model/gridColumns.ts';
import { EDGE } from '../model/gridSize.ts';
import { LABELS } from '../model/labels.ts';
import { AverageCard } from './AverageCard.tsx';
import css from './AverageRow.module.css';
import { Grade } from './Grade.tsx';
import type { AverageProps, Results } from './gridContext.ts';
import { averageUnder, useAverageCard } from './useAverageCard.ts';
import { useStop } from './useStop.ts';

/** What the pointer and the keys do on the averages, and the card on one. */
function useAverages(columns: readonly GridColumn[], results: Results) {
  const { row, stop, onStop, onArrow, withStop } = useStop('average', columns.length);
  const { on, close, hands } = useAverageCard();
  const workOf = (button: HTMLElement | null) =>
    button ? columns[Number(button.dataset['average'])]?.assessment : null;
  const onClick = (event: MouseEvent) => {
    const button = averageUnder(event);
    const work = workOf(button);
    if (!work || !button) return;
    // Safari doesn't give a pressed button the keyboard.
    onStop(Number(button.dataset['average']));
    close();
    results.toggle(work.id, button);
  };
  const assessment = workOf(on);
  const hasCard = assessment && assessment.id !== results.openOn && assessment.scoring !== 'dibels';
  const card = on && hasCard ? { assessment, cell: on, onGone: close } : null;
  return { row, stop, onStop, withStop, card, hands: { ...hands, onClick, onKeyDown: onArrow } };
}

function Name(props: { readonly classId: ClassId; readonly width: number; readonly isTall: boolean }) {
  const overall = useDoor(() => readClassOverall(props.classId));
  return (
    <div
      role="rowheader"
      aria-colindex={1}
      data-average-name
      className={css['name']}
      style={{ width: props.width - EDGE }}
    >
      {LABELS.classAverage}
      <Grade grades={overall.text ? [overall] : []} word="" isLarge={props.isTall} />
    </div>
  );
}

/** The Class Average under every column: the whole class's, whatever the search or the filters leave. Each opens its
    Class Results. They are one Tab stop, and the arrows go along them. */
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
  readonly results: Results;
}) {
  const { classId, Average, columns, results } = props;
  const { row, stop, onStop, withStop, card, hands } = useAverages(columns, results);
  return (
    <div
      ref={row}
      role="row"
      tabIndex={-1}
      aria-rowindex={props.row + 2}
      className={css['row']}
      style={{ top: props.top, height: props.height }}
      {...hands}
    >
      <Name classId={classId} width={props.names} isTall={props.isTall} />
      {withStop(props.drawn).map(at => {
        const column = columns[at];
        return (
          column && (
            <Average
              key={column.key}
              classId={classId}
              column={column}
              at={at}
              left={props.names + column.left}
              isLit={at === props.lit}
              isOpen={column.assessment.id === results.openOn}
              isStop={at === stop}
              onStop={onStop}
            />
          )
        );
      })}
      {card && <AverageCard classId={classId} {...card} />}
    </div>
  );
});
