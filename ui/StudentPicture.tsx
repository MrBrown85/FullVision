import css from './StudentPicture.module.css';

/** A student's initials on their own colour. The name is beside it, so a screen reader skips it. */
export function StudentPicture({ initials, colour }: { readonly initials: string; readonly colour: string }) {
  return (
    <span className={css['picture']} style={{ background: colour }} aria-hidden="true">
      {initials}
    </span>
  );
}
