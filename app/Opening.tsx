import { Failed } from './Failed.tsx';
import css from './Opening.module.css';

/** While the teacher's classes open. A quick start never shows it. */
export function Opening({ hasFailed = false }: { readonly hasFailed?: boolean }) {
  if (!hasFailed)
    return (
      <p className={css['opening']} role="status">
        Opening your gradebook…
      </p>
    );
  return (
    <main className={css['failed']}>
      <Failed title="FullVision Didn’t Open">
        Check your internet connection, then try again. Nothing you saved is lost.
      </Failed>
    </main>
  );
}
