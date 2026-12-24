import type { KeyboardEvent } from 'react';
import { LABELS } from '../../model/labels.ts';
import css from './Starts.module.css';

export type StartId = 'blank' | 'choose' | 'copy';

export interface Start {
  readonly id: StartId;
  readonly name: string;
  readonly shortName: string;
  /** What it does, or why it can't be used. */
  readonly about: string;
  readonly isOff: boolean;
}

/** The three ways to start a rubric: tabs with one stop. The arrows, Home and End move, and a second press closes one. */
export function Starts(props: {
  readonly starts: readonly Start[];
  readonly open: StartId | null;
  /** What the open one shows. */
  readonly panel: string;
  /** What is wrong, by its id. */
  readonly 'aria-describedby': string | undefined;
  readonly onPress: (id: StartId) => void;
}) {
  const { starts, open } = props;
  const move = (event: KeyboardEvent<HTMLElement>) => {
    const tabs = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const at = tabs.findIndex(tab => tab === document.activeElement);
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    const to = by ? (at + by + tabs.length) % tabs.length : { Home: 0, End: tabs.length - 1 }[event.key];
    if (to === undefined || at < 0) return;
    event.preventDefault();
    tabs[to]?.focus();
  };
  return (
    <div className={css['starts']} role="tablist" aria-label={LABELS.startRubric} tabIndex={-1} onKeyDown={move}>
      {starts.map(({ id, name, shortName, about, isOff }) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`${props.panel}-${id}`}
          className={css['start']}
          aria-describedby={props['aria-describedby']}
          aria-selected={open === id}
          aria-controls={open === id ? props.panel : undefined}
          tabIndex={id === (open ?? 'blank') ? 0 : -1}
          disabled={isOff}
          onClick={() => props.onPress(id)}
        >
          <b className={css['name']}>{name}</b>
          <b className={css['short']}>{shortName}</b>
          <span>{about}</span>
        </button>
      ))}
    </div>
  );
}
