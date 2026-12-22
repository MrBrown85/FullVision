import { useState } from 'react';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import { continueWithGoogle } from '../../data-api/signIn.ts';
import { isTrial } from '../../data-api/trial.ts';
import { todayAt } from '../pages.ts';
import { TryDemo } from './TryDemo.tsx';
import { NewPasswordForm, SignInForm, SignUpForm } from './forms.tsx';
import google from './google.svg';
import { Inbox } from './Inbox.tsx';
import { useTitle } from '../useTitle.ts';
import css from './SignIn.module.css';
import type { View } from './useSignIn.ts';
import { useSignIn } from './useSignIn.ts';

/** The sign-in page. */
export function SignIn() {
  const page = useSignIn();
  useTitle('Sign In — FullVision');
  // Kept here, so they are still typed after Check Your Inbox or the other tab.
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const steps = { follow: page.follow, say: page.say, askRestore: page.askRestore };
  const typed = { email, onEmail: setEmail, name, onName: setName, isMoved: page.isMoved };
  return (
    <div className={css['page']}>
      <main className={css['card']}>
        <Name />
        {(page.view === 'signIn' || page.view === 'signUp') && (
          <Tabs selectedKey={page.view} onSelectionChange={key => page.show(key === 'signUp' ? 'signUp' : 'signIn')}>
            <Choices />
            <Said {...page.said} />
            <Google onChoose={async () => page.follow(await continueWithGoogle())} />
            <TabPanel id={'signIn' satisfies View} className={css['panel'] ?? ''}>
              <SignInForm {...steps} {...typed} />
            </TabPanel>
            <TabPanel id={'signUp' satisfies View} className={css['panel'] ?? ''}>
              <SignUpForm {...steps} {...typed} />
            </TabPanel>
            {isTrial() ? <OnTrial /> : <TryDemo />}
          </Tabs>
        )}
        {(page.view === 'inbox' || page.view === 'newPassword') && <Said {...page.said} />}
        {page.view === 'inbox' && <Inbox {...steps} email={email} wasRefused={!!page.said.problem} show={page.show} />}
        {page.view === 'newPassword' && <NewPasswordForm {...steps} />}
        {page.view === 'opening' && (
          <p className={css['opening']} role="status">
            Opening your gradebook…
          </p>
        )}
        <p className={css['hint']}>
          <a href={todayAt('/privacy.html')}>Privacy Policy</a>
        </p>
      </main>
      {page.box}
    </div>
  );
}

/** New accounts are not made while the new app is tried. */
function Choices() {
  return (
    <TabList className={css['tabs'] ?? ''} aria-label="Sign in or sign up">
      <Tab id={'signIn' satisfies View} className={css['tab'] ?? ''}>
        Sign In
      </Tab>
      {!isTrial() && (
        <Tab id={'signUp' satisfies View} className={css['tab'] ?? ''}>
          Sign Up
        </Tab>
      )}
    </TabList>
  );
}

function OnTrial() {
  return (
    <p className={css['hint']}>
      This is the new FullVision, still being built. <a href={todayAt('/')}>Go to Today’s FullVision</a>
    </p>
  );
}

function Name() {
  return (
    <>
      <img className={css['mark']} src="/favicon.svg" alt="" />
      <h1 className={css['title']}>FullVision</h1>
      <p className={css['subtitle']}>The Gradebook for Communicating Student Learning in BC</p>
    </>
  );
}

/** What went wrong or right. Always here, so a screen reader hears it change. */
function Said({ problem = '', news = '' }: { readonly problem?: string; readonly news?: string }) {
  return (
    <>
      <div className={css['problem']} role="alert">
        {problem}
      </div>
      <div className={css['news']} role="status">
        {problem ? '' : news}
      </div>
    </>
  );
}

function Google({ onChoose }: { readonly onChoose: () => Promise<boolean> }) {
  const [isBusy, setIsBusy] = useState(false);
  const choose = async () => {
    setIsBusy(true);
    setIsBusy(await onChoose());
  };
  return (
    <>
      <button
        type="button"
        className={css['google']}
        disabled={isBusy}
        onClick={() => void choose().catch(reportError)}
      >
        <img src={google} width="18" height="18" alt="" />
        {isBusy ? 'Opening Google…' : 'Continue with Google'}
      </button>
      <div className={css['or']}>or use your email</div>
    </>
  );
}
