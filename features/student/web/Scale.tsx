import type { LevelScale } from '../model/competencies.ts';
import css from './Scale.module.css';

const GAP = 4;

/** Where a fill would end at that level, but never outside the scale. */
const placeOf = ({ across, gaps }: NonNullable<LevelScale['start']>) =>
  `clamp(1px, calc((100% - ${3 * GAP}px) * ${across} + ${gaps * GAP}px), calc(100% - 1px))`;

/** The 1 to 4 scale: four cells filled to the level, with a mark where the first scores started. The words beside it say
 * the same, so a screen reader passes it over. */
export function Scale({ level, cells, start }: LevelScale) {
  return (
    <span className={css['scale']} style={{ gap: GAP }} data-level={level} aria-hidden>
      {cells.map((full, at) => (
        <span key={at} className={css['cell']}>
          <span style={{ width: `${full}%` }} />
        </span>
      ))}
      {start && <span className={css['start']} style={{ left: placeOf(start) }} />}
    </span>
  );
}
