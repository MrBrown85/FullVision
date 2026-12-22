// The small marks a score can carry, the same in a cell and in the key.
import { Icon } from '../../../ui/Icon.tsx';
import css from './marks.module.css';

export const Missing = () => <span className={css['missing']}>M</span>;
export const Excused = () => <span className={css['excused']}>EXC</span>;

export const Late = () => (
  <span className={css['late']} title="Late">
    L
  </span>
);

export const Separate = () => (
  <span className={css['separate']} title="Graded Separately">
    S
  </span>
);

export const ToGrade = () => (
  <span className={css['toGrade']}>
    <Icon name="tray" />
  </span>
);

export const Photos = () => (
  <span className={css['photos']}>
    <Icon name="camera" />
  </span>
);

export const Revising = () => (
  <span className={css['revising']}>
    <Icon name="revise" />
  </span>
);

export const Asked = () => <span className={css['asked']} />;
