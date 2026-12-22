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
      <h1 className={css['title']}>FullVision Didn’t Open</h1>
      <p>Check your internet connection, then try again. Nothing you saved is lost.</p>
      <button type="button" className={css['again']} onClick={() => location.reload()}>
        Try Again
      </button>
    </main>
  );
}
