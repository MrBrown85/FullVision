import type { KeyboardEvent, PointerEvent } from 'react';
import css from './EdgeHandle.module.css';

interface Props {
  readonly label: string;
  readonly tip?: string;
  /** Which way it moves: across for the names, down for the titles. */
  readonly way: 'across' | 'down';
  readonly at: number;
  /** Where the titles' edge begins, beside the names. */
  readonly from?: number;
  readonly size: number;
  readonly least: number;
  readonly most: number;
  readonly onMove: (size: number) => void;
  readonly onKeep: (size: number) => void;
  readonly onFit: () => void;
}

/** Follows the pointer from the press to the release. A press that goes nowhere keeps nothing. */
function drag(event: PointerEvent<HTMLElement>, { way, size, onMove, onKeep }: Props): void {
  event.preventDefault();
  const placeOf = (at: { clientX: number; clientY: number }) => (way === 'across' ? at.clientX : at.clientY);
  const handle = event.currentTarget;
  const from = placeOf(event);
  const move = (moved: globalThis.PointerEvent) => onMove(size + placeOf(moved) - from);
  const stop = (moved: globalThis.PointerEvent) => {
    handle.removeEventListener('pointermove', move);
    handle.removeEventListener('pointerup', stop);
    handle.removeEventListener('pointercancel', stop);
    if (placeOf(moved) !== from) onKeep(size + placeOf(moved) - from);
  };
  handle.setPointerCapture(event.pointerId);
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', stop);
  handle.addEventListener('pointercancel', stop);
}

function step(event: KeyboardEvent, { way, size, onKeep }: Props): void {
  const [less, more] = way === 'across' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
  if (event.key !== less && event.key !== more) return;
  event.preventDefault();
  onKeep(size + (event.key === more ? 8 : -8));
}

/** The edge of the names or the titles: it drags, and moves by arrow key. A double-click fits it again. */
export function EdgeHandle(props: Props) {
  const { way, at } = props;
  return (
    <div
      role="separator"
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a separator that moves is a control (WAI-ARIA, window splitter)
      tabIndex={0}
      className={css[way]}
      style={way === 'across' ? { left: at } : { top: at, left: props.from }}
      title={props.tip}
      aria-label={props.label}
      aria-orientation={way === 'across' ? 'vertical' : 'horizontal'}
      aria-valuemin={props.least}
      aria-valuemax={props.most}
      aria-valuenow={props.size}
      onPointerDown={event => drag(event, props)}
      onDoubleClick={props.onFit}
      onKeyDown={event => step(event, props)}
    />
  );
}
