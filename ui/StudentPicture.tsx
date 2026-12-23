import css from './StudentPicture.module.css';

/** A student's initials on their own colour. The name is beside it, so a screen reader skips it. */
export function StudentPicture(props: {
  readonly initials: string;
  readonly colour: string;
  /** Beside a name in a line of words. */
  readonly isSmall?: boolean;
}) {
  return (
    <span
      className={css['picture']}
      data-small={props.isSmall || undefined}
      style={{ background: props.colour }}
      aria-hidden="true"
    >
      {props.initials}
    </span>
  );
}
