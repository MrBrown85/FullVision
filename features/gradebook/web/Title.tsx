import type { Assessment } from '../../../data-api/assessments.ts';
import { NEEDS_CATEGORY, NEEDS_CATEGORY_TIP, titleLine } from '../model/columnTitle.ts';
import css from './Titles.module.css';

interface Props {
  readonly assessment: Assessment;
  readonly column: number;
  readonly left: number;
  readonly width: number;
  readonly room: number;
  readonly isLit: boolean;
  readonly isOpen: boolean;
  readonly isStop: boolean;
  readonly onStop: (column: number) => void;
}

/** One slanted title: a button for its menu, leaning over the columns to its right. */
export function Title(props: Props) {
  const { assessment, column } = props;
  const isPoints = assessment.scoring === 'points' || assessment.scoring === 'complete';
  const colour = assessment.colour || 'var(--border)';
  return (
    <div
      role="columnheader"
      aria-colindex={column + 2}
      className={css['title']}
      style={{ left: props.left, width: props.width }}
      data-points={isPoints || undefined}
      data-lit={props.isLit || undefined}
    >
      <div className={css['fill']} style={isPoints ? undefined : { background: colour }} />
      <Label {...props} />
      <div className={css['stripe']} style={isPoints ? undefined : { background: colour }} />
    </div>
  );
}

function Label({ assessment, column, room, isStop, isOpen, onStop }: Props) {
  return (
    <button
      type="button"
      className={css['label']}
      style={{ width: room }}
      title={assessment.title}
      tabIndex={isStop ? 0 : -1}
      aria-haspopup="menu"
      aria-expanded={isOpen}
      data-title={column}
      onFocus={() => onStop(column)}
    >
      <span className={css['nameRow']}>
        <span className={css['name']}>{assessment.title}</span>
        <span className={css['mark']} aria-hidden="true">
          ▾
        </span>
      </span>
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
    </button>
  );
}
