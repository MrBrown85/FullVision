import { inFull } from './inFull.ts';
import css from './LevelBadge.module.css';

/** The Small Level Badge: a grade's words on a tint of its level, 0 (none) to 4. */
export function LevelBadge({
  text,
  level,
  title,
}: {
  readonly text: string;
  readonly level: number;
  readonly title: string;
}) {
  return (
    <span className={css['badge']} data-level={level} title={title || inFull(text) || undefined}>
      {text}
    </span>
  );
}
