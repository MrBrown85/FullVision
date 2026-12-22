import { memo } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import { NEEDS_CATEGORY, NEEDS_CATEGORY_TIP, titleLine } from '../model/columnTitle.ts';
import type { GridColumn } from '../model/gridColumns.ts';
import { titleRoom } from '../model/gridSize.ts';
import css from './Titles.module.css';

/** The slanted titles over the columns that are drawn. */
export const Titles = memo(function Titles(props: {
  readonly columns: readonly GridColumn[];
  readonly drawn: readonly number[];
  readonly names: number;
  readonly height: number;
  readonly lit: number | null;
}) {
  return (
    <div role="row" aria-rowindex={1} className={css['titles']} style={{ height: props.height }} data-titles>
      {props.drawn.map(at => {
        const column = props.columns[at];
        return (
          column && (
            <Title
              key={column.key}
              assessment={column.assessment}
              column={at}
              left={props.names + column.left}
              room={titleRoom(props.height)}
              isLit={props.lit === at}
            />
          )
        );
      })}
    </div>
  );
});

function Title(props: {
  readonly assessment: Assessment;
  readonly column: number;
  readonly left: number;
  readonly room: number;
  readonly isLit: boolean;
}) {
  const { assessment } = props;
  const isPoints = assessment.scoring === 'points' || assessment.scoring === 'complete';
  const colour = assessment.colour || 'var(--border)';
  return (
    // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- its title is its text, below
    <div
      role="columnheader"
      aria-colindex={props.column + 2}
      className={css['title']}
      style={{ left: props.left }}
      data-points={isPoints || undefined}
      data-lit={props.isLit || undefined}
    >
      <div className={css['fill']} style={isPoints ? undefined : { background: colour }} />
      <div className={css['label']} style={{ width: props.room }} title={assessment.title}>
        <span className={css['name']}>{assessment.title}</span>
        <span className={css['line']}>
          {titleLine(assessment)}
          {assessment.needsCategory && (
            <>
              {' · '}
              <span className={css['needs']} title={NEEDS_CATEGORY_TIP}>
                {NEEDS_CATEGORY}
              </span>
            </>
          )}
        </span>
      </div>
      <div className={css['stripe']} style={isPoints ? undefined : { background: colour }} />
    </div>
  );
}
