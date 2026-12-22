import type { ReactNode } from 'react';
import css from './Ring.module.css';

/** A ring divided among the class, starting from the top, with one figure in the middle. */
export function Ring(props: {
  readonly size: number;
  /** What it shows, to a screen reader. */
  readonly words: string;
  readonly middle: string | number;
  readonly level?: number;
  readonly name: string;
  readonly children: ReactNode;
}) {
  const { size } = props;
  return (
    <div className={css['ring']} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} fill="none" role="img" aria-label={props.words}>
        {props.children}
      </svg>
      <div className={css['middle']} data-level={props.level}>
        <b>{props.middle}</b>
        <span>{props.name}</span>
      </div>
    </div>
  );
}
