import type { ReactNode } from 'react';
import { useId } from 'react';
import css from './Labelled.module.css';

/** What a box takes to be named, and to say what is wrong with it and the hint. */
interface Said {
  readonly id: string;
  readonly 'aria-invalid': boolean;
  readonly 'aria-describedby': string | undefined;
}

/** Something to fill in, with its name above it. Below it, what is wrong with it and a hint. */
export function Labelled(props: {
  readonly label: string;
  readonly problem?: string | undefined;
  readonly hint?: ReactNode;
  readonly children: (said: Said) => ReactNode;
}) {
  const id = useId();
  const { problem, hint } = props;
  const said = [problem && `${id}-problem`, hint && `${id}-hint`].filter(Boolean).join(' ');
  return (
    <div className={css['labelled']}>
      <label className={css['label']} htmlFor={id}>
        {props.label}
      </label>
      {props.children({ id, 'aria-invalid': !!problem, 'aria-describedby': said || undefined })}
      {problem && (
        <p id={`${id}-problem`} className={css['problem']}>
          {problem}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className={css['hint']}>
          {hint}
        </p>
      )}
    </div>
  );
}
