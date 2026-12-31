import css from './LevelDot.module.css';

/** A level's colour beside its name in a menu, in an icon's place. */
export const LevelDot = ({ level }: { readonly level: number }) => (
  <i aria-hidden="true" className={css['dot']} data-level={Math.floor(level)} />
);
