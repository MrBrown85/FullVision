import { countUnsent } from '../data-api/signIn.ts';
import { isTrial } from '../data-api/trial.ts';
import { useQuestion } from '../ui/useQuestion.tsx';
import css from './NotBuilt.module.css';
import { SIGN_IN_PAGE, todayAt } from './pages.ts';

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

/** Every page, for a teacher with no classes. TEMPORARY until 2027-06-30: Create Class takes the link's place. */
export function NoClasses() {
  const { box, ask } = useQuestion();
  const openDemo = async () => {
    const message = DEMO.message + lost(countUnsent());
    if (await ask({ ...DEMO, message })) location.assign(`${SIGN_IN_PAGE}?demo=1`);
  };
  return (
    <section className={css['box']}>
      <h1 className={css['title']}>No Classes Yet</h1>
      <p className={css['text']}>Make your first class in today’s FullVision, then reload this page.</p>
      <a className={css['link']} href={todayAt('/dashboard')}>
        Open Today’s FullVision
      </a>
      {/* The new app has no Demo Mode while it is tried. */}
      {!isTrial() && (
        <button type="button" className={css['link']} onClick={() => void openDemo().catch(reportError)}>
          Open Demo Mode
        </button>
      )}
      {box}
    </section>
  );
}
