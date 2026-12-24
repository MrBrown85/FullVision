import { LABELS } from '../model/labels.ts';
import css from './Students.module.css';

/** In place of the students when none fit. */
export const NoMatches = () => (
  <div className={css['none']} role="status">
    <p className={css['noneTitle']}>{LABELS.noMatches}</p>
    <p>{LABELS.tryAdjusting}</p>
  </div>
);
