import { LABELS } from './labels.ts';
import css from './StatusMark.module.css';

// The Status Marks: M, EXC and L, the same wherever a student's work has one.
export const Missing = () => <span className={css['missing']}>{LABELS.missingMark}</span>;
export const Excused = () => <span className={css['excused']}>{LABELS.excusedMark}</span>;

export const Late = () => (
  <span className={css['late']} title="Late">
    {LABELS.lateMark}
  </span>
);
