import type { ReactNode } from 'react';
import { useId } from 'react';
import type { Stop } from '../model/draft.ts';
import css from './Part.module.css';

/** What a box says of itself to a screen reader: that it is wrong, and the words under it. */
interface Said {
  readonly 'aria-invalid': boolean;
  readonly 'aria-describedby': string | undefined;
}

/** One thing to fill in: its name, its box, and under them what is wrong or worth knowing. */
export function Part(props: {
  readonly name: string;
  /** What Create may stop at. */
  readonly at?: Stop['at'];
  readonly problem?: string | undefined;
  readonly hint?: ReactNode;
  readonly children: (said: Said) => ReactNode;
}) {
  const { problem, hint } = props;
  const id = useId();
  return (
    <div className={css['part']} data-part={props.at}>
      <label className={css['field']}>
        <span className={css['name']}>{props.name}</span>
        {props.children({ 'aria-invalid': !!problem, 'aria-describedby': problem || hint ? id : undefined })}
      </label>
      <Note id={id} problem={problem} hint={hint} />
    </div>
  );
}

/** What is wrong, or else what is worth knowing. It is always here, so a screen reader hears it fill. */
export function Note(props: { readonly id: string; readonly problem: string | undefined; readonly hint: ReactNode }) {
  const { id, problem, hint } = props;
  return (
    <div id={id} className={css['note']}>
      {problem && (
        <p role="alert" className={css['problem']}>
          {problem}
        </p>
      )}
      <p role="status" className={css['hint']}>
        {!problem && hint}
      </p>
    </div>
  );
}
