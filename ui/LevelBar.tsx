import css from './LevelBar.module.css';

interface Level {
  readonly level: number;
  readonly name: string;
  readonly count: number;
}

/** A small square in a level's colour, beside its name. */
export const LevelDot = ({ level }: { readonly level: number }) => <span className={css['dot']} data-level={level} />;

/** "0 Emerging, 5 Developing": what a chart of levels says to a screen reader. */
export const levelWords = (levels: readonly Level[]): string =>
  levels.map(({ count, name }) => `${count} ${name}`).join(', ');

/** The Level Spread Bar: how many are at each level, as a bar and as counts under it. Nothing when nobody has one. */
export function LevelBar({ levels }: { readonly levels: readonly Level[] }) {
  if (!levels.some(({ count }) => count)) return null;
  return (
    <div className={css['spread']}>
      <div className={css['bar']} role="img" aria-label={levelWords(levels)}>
        {levels.map(
          ({ level, count }) => count > 0 && <span key={level} data-level={level} style={{ flexGrow: count }} />,
        )}
      </div>
      <div className={css['counts']}>
        {levels.map(({ level, name, count }) => (
          <div key={level} data-level={level}>
            <b>{count}</b>
            <span>{name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
