import type { KeyboardEvent, PointerEvent } from 'react';
import type { WeightedCategory } from '../../../data-api/percentSetup.ts';
import { LABELS } from '../model/labels.ts';
import { totalOf } from '../model/percentDraft.ts';
import css from './Categories.module.css';
import parts from './Parts.module.css';

const BY: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 };

/** Each category's share. With `onSplit`, a line between two can be dragged, or moved with the arrow keys. */
export function WeightBar(props: {
  readonly categories: readonly WeightedCategory[];
  readonly onSplit: ((at: number, weight: number) => void) | null;
}) {
  const { categories, onSplit } = props;
  const total = totalOf(categories);
  if (total <= 0) return null;
  const nameOf = ({ name }: WeightedCategory) => name.trim() || LABELS.unnamed;
  return (
    <div>
      <div className={css['bar']}>
        {categories.map(each => (
          <span
            key={each.id}
            className={css['share']}
            style={{ width: `${(each.weight / total) * 100}%` }}
            title={`${nameOf(each)} ${each.weight}%`}
          >
            <span>{nameOf(each)}</span>
            <span>{each.weight}%</span>
          </span>
        ))}
        {onSplit &&
          categories.slice(1).map((next, at) => <Line key={next.id} {...{ categories, at, total, onSplit }} />)}
      </div>
      {onSplit && categories.length > 1 && <p className={parts['hint']}>{LABELS.dragLine}</p>}
    </div>
  );
}

function Line(props: {
  readonly categories: readonly WeightedCategory[];
  readonly at: number;
  readonly total: number;
  readonly onSplit: (at: number, weight: number) => void;
}) {
  const { categories, at, total, onSplit } = props;
  const [one, other] = [categories[at], categories[at + 1]];
  if (!one || !other) return null;
  const before = totalOf(categories.slice(0, at));
  const onKeyDown = (event: KeyboardEvent) => {
    const by = BY[event.key];
    if (!by || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    onSplit(at, one.weight + by * (event.shiftKey ? 5 : 1));
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.parentElement?.getBoundingClientRect();
    if (box?.width) onSplit(at, ((event.clientX - box.left) / box.width) * total - before);
  };
  return (
    <span
      role="slider"
      tabIndex={0}
      className={css['line']}
      style={{ left: `${((before + one.weight) / total) * 100}%` }}
      aria-label={`Between ${one.name} and ${other.name}`}
      aria-valuemin={0}
      aria-valuemax={one.weight + other.weight}
      aria-valuenow={one.weight}
      aria-valuetext={`${one.name} ${one.weight}%, ${other.name} ${other.weight}%`}
      onKeyDown={onKeyDown}
      onPointerDown={event => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={onPointerMove}
    />
  );
}
