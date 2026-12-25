import type { LevelShown } from '../model/competencies.ts';
import css from './LevelPill.module.css';

/** A grade's words on a tint of its level. */
export const LevelPill = ({ text, level }: LevelShown) => (
  <span className={css['pill']} data-level={level}>
    {text}
  </span>
);
