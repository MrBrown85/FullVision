import type { GraderShown } from '../model/grader.ts';
import css from './Foot.module.css';

/** The grade so far, always in view. */
export const Foot = ({ shown }: { readonly shown: GraderShown }) => (
  <footer className={css['foot']}>
    {shown.grade && (
      <p className={css['grade']} aria-live="polite">
        <span data-tone={shown.grade.tone} data-level={shown.grade.level}>
          {shown.grade.words}
        </span>
      </p>
    )}
  </footer>
);
