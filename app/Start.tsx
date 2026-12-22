import css from './NotBuilt.module.css';

/** TEMPORARY until 2027-03-31: the sign-in page takes this place. */
export function Start() {
  return (
    <main className={css['box']}>
      <h1 className={css['title']}>The New FullVision</h1>
      <p className={css['text']}>Signing in isn’t here yet. Demo Mode is, with a sample Science 8 class.</p>
      <a className={css['link']} href="/?demo=1">
        Open Demo Mode
      </a>
    </main>
  );
}
