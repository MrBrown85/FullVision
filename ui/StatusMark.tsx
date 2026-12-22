import css from './StatusMark.module.css';

// The Status Marks: M, EXC and L, the same wherever a student's work has one.
export const Missing = () => <span className={css['missing']}>M</span>;
export const Excused = () => <span className={css['excused']}>EXC</span>;

export const Late = () => (
  <span className={css['late']} title="Late">
    L
  </span>
);
