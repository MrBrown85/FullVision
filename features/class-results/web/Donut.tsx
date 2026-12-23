import { LevelDot, levelWords } from '../../../ui/LevelBar.tsx';
import { LABELS } from '../model/labels.ts';
import { levelKey } from '../model/picks.ts';
import { arcs, shareOf } from '../model/ring.ts';
import css from './Donut.module.css';
import { Ring } from './Ring.tsx';
import type { SpreadProps } from './Spread.tsx';

/** How the class divides among the levels, each with the points it takes. */
export function Donut({ spread, picked, onPick }: SpreadProps) {
  const levels = spread.levels.map(level => ({
    ...level,
    count: level.students.length,
    isPicked: levelKey(level.level) === picked,
  }));
  const total = levels.reduce((sum, { count }) => sum + count, 0);
  return (
    <div className={css['donut']}>
      <Ring size={168} words={levelWords(levels)} middle={total} name={LABELS.scored}>
        <Slices levels={levels} />
      </Ring>
      <div className={css['levels']}>
        {levels.map(({ level, name, points, count, isPicked }) => (
          <button
            key={level}
            type="button"
            className={css['level']}
            data-level={level}
            aria-pressed={isPicked}
            disabled={!count}
            onClick={() => onPick(levelKey(level))}
          >
            <LevelDot level={level} />
            <span>
              {name}
              {points && <span className={css['points']}> · {points}</span>}
            </span>
            <b>{count}</b>
            <span className={css['share']}>{shareOf(count, total)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The picked one is thicker, and the others fade. */
function Slices(props: {
  readonly levels: readonly { readonly level: number; readonly count: number; readonly isPicked: boolean }[];
}) {
  const { levels } = props;
  const counts = levels.map(({ count }) => count);
  const slices = arcs(counts, 64, 3);
  const hasPicked = levels.some(({ isPicked }) => isPicked);
  return levels.map(({ level, isPicked }, at) => {
    const arc = slices[at];
    return (
      arc && (
        <circle
          key={level}
          cx="84"
          cy="84"
          r="64"
          data-level={level}
          stroke="var(--level)"
          strokeWidth={isPicked ? 30 : 24}
          strokeDasharray={arc.dashes}
          strokeDashoffset={arc.offset}
          opacity={hasPicked && !isPicked ? 0.35 : 1}
        />
      )
    );
  });
}
