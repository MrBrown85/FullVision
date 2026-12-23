import type { ReactNode } from 'react';
import type { Stop } from '../model/draft.ts';
import css from './Part.module.css';

/** One thing to fill in: its name, its box, and under them what is wrong or worth knowing. */
export function Part(props: {
  readonly name: string;
  /** What Create may stop at. */
  readonly at?: Stop['at'];
  readonly problem?: string | undefined;
  readonly hint?: ReactNode;
  readonly children: ReactNode;
}) {
  const { problem } = props;
  return (
    <div className={css['part']} data-part={props.at} data-wrong={problem !== undefined || undefined}>
      <label className={css['field']}>
        <span className={css['name']}>{props.name}</span>
        {props.children}
      </label>
      <Note problem={problem} hint={props.hint} />
    </div>
  );
}

/** What is wrong, or else what is worth knowing. */
export function Note({ problem, hint }: { readonly problem: string | undefined; readonly hint: ReactNode }) {
  if (problem)
    return (
      <p role="alert" className={css['problem']}>
        {problem}
      </p>
    );
  return hint && <p className={css['hint']}>{hint}</p>;
}
