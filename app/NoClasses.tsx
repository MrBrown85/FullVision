import { isDemo } from '../data-api/open.ts';
import { countUnsent } from '../data-api/signIn.ts';
import { isTrial } from '../data-api/trial.ts';
import { useQuestion } from '../ui/useQuestion.tsx';
import { demoQuestion } from './demoQuestion.ts';
import css from './Notice.module.css';
import { CLASS_SETTINGS_PAGE, SIGN_IN_PAGE, todayAt } from './pages.ts';

/** Every page, for a teacher with no classes. */
export function NoClasses() {
  const { box, ask } = useQuestion();
  const openDemo = async () => {
    // With changes waiting to be sent, that address asks for itself (DemoAddress.tsx).
    if ((await countUnsent()) || (await ask(await demoQuestion()))) location.assign(`${SIGN_IN_PAGE}?demo=1`);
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
