// The small marks a score can carry besides Missing, Excused and Late (ui/StatusMark.tsx), the same in a cell and in the key.
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../../../ui/labels.ts';
import css from './marks.module.css';

export const Separate = () => (
  <span className={css['separate']} title="Graded Separately">
    {LABELS.separateMark}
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
