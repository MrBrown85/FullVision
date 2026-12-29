import { startPage } from '../../data-api/phoneApp.ts';
import { startDemo } from '../../data-api/signIn.ts';
import css from './SignIn.module.css';

export function TryDemo() {
  return (
    <div className={css['demo']}>
      <div className={css['or']}>or</div>
      <button
        type="button"
        className={css['quiet']}
        onClick={() => {
          if (startDemo(true)) location.assign(startPage());
        }}
      >
        Try Demo Mode
      </button>
      <p className={css['hint']}>
        Skip sign-in and explore with the Science 8 sample class. Data stays on this device only.
      </p>
    </div>
  );
}
