import { isDemo } from '../data-api/open.ts';
import { countUnsent } from '../data-api/signIn.ts';
import { isTrial } from '../data-api/trial.ts';
import { useQuestion } from '../ui/useQuestion.tsx';
import css from './Notice.module.css';
import { CLASS_SETTINGS_PAGE, SIGN_IN_PAGE, todayAt } from './pages.ts';

const DEMO = {
  title: 'Open Demo Mode',
  message:
    'Demo Mode opens a sample Science 8 class on this device and clears the FullVision data stored on it. ' +
    'Classes saved to your account are not changed. ' +
    'To return to your account, choose Sign Out in the account menu, then sign in.',
  yes: 'Open Demo Mode',
};

function lost(unsent: number): string {
  if (!unsent) return '';
  const changes = unsent === 1 ? '1 change on this device has' : `${unsent} changes on this device have`;
  return ` ${changes} not been sent to your account and will be lost.`;
}

/** Every page, for a teacher with no classes. */
export function NoClasses() {
  const { box, ask } = useQuestion();
  const openDemo = async () => {
    const message = DEMO.message + lost(countUnsent());
    if (await ask({ ...DEMO, message })) location.assign(`${SIGN_IN_PAGE}?demo=1`);
  };
  return (
    <section className={css['box']}>
      <h1 className={css['title']}>No Classes Yet</h1>
      <p className={css['text']}>Build a class from BC curriculum courses, then add students.</p>
      <a className={css['link']} href={`${CLASS_SETTINGS_PAGE}?manage=new`}>
        Create a Class
      </a>
      {/* The new app has no Demo Mode while it is tried. */}
      {!isTrial() && !isDemo() && (
        <>
          <h2 className={css['title']}>Try Demo Mode</h2>
          <p className={css['text']}>
            Or look around a sample Science 8 class with 27 students. Nothing is saved to your account.
          </p>
          <button type="button" className={css['link']} onClick={() => void openDemo().catch(reportError)}>
            Open Demo Mode
          </button>
        </>
      )}
      <a className={css['link']} href={todayAt('/help/create-a-class')} target="_blank" rel="noopener">
        Getting Started Guide
      </a>
      {box}
    </section>
  );
}
