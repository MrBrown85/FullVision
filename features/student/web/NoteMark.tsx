import type { ObservationType } from '../../../data-api/observations.ts';
import css from './NoteMark.module.css';

/** A dot in an observation's colour. */
export const NoteMark = ({ type }: { readonly type: ObservationType | null }) => (
  <span className={css['mark']} data-type={type ?? undefined} aria-hidden />
);
