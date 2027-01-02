import type { ReactNode } from 'react';
import { useState } from 'react';
import type { AskRestore, SignInStep } from '../../data-api/signIn.ts';
import { createAccount, saveNewPassword, sendResetLink, signInWithPassword } from '../../data-api/signIn.ts';
import { useUnsaved } from '../../data-api/useDoor.ts';
import { Field } from '../../ui/Field.tsx';
import css from './SignIn.module.css';

export interface Steps {
  /** Follows a step. True when the page is leaving. */
  readonly follow: (step: SignInStep) => boolean;
  readonly say: (said: Pick<SignInStep, 'problem' | 'news'>) => void;
  readonly askRestore: AskRestore;
}

interface Typed {
  readonly email: string;
  readonly onEmail: (email: string) => void;
  readonly name: string;
  readonly onName: (name: string) => void;
  /** The teacher was brought here, so the cursor goes to what they type next. */
  readonly isMoved: boolean;
}

const MISMATCH: SignInStep = { to: 'here', problem: 'Passwords do not match.' };
const SHORTEST = 6;

/** One form, its button and what the button does. The button waits for the step, and stays busy when it leaves. */
export function StepForm(props: {
  readonly steps: Steps;
  readonly button: string;
  readonly busy: string;
  readonly take: () => Promise<SignInStep>;
  readonly children: ReactNode;
}) {
  const [isBusy, setIsBusy] = useState(false);
  const submit = async () => {
    props.steps.say({});
    setIsBusy(true);
    setIsBusy(props.steps.follow(await props.take()));
  };
  return (
    <form
      className={css['form']}
      onSubmit={event => {
        event.preventDefault();
        submit().catch(reportError);
      }}
    >
      {props.children}
      <button type="submit" className={css['submit']} disabled={isBusy}>
        {isBusy ? props.busy : props.button}
      </button>
    </form>
  );
}

const EmailField = ({ email, onEmail, isFirst = false }: Pick<Typed, 'email' | 'onEmail'> & { isFirst?: boolean }) => (
  <Field
    isFirst={isFirst}
    label="Email"
    type="email"
    placeholder="you@school.ca"
    fills="email"
    text={email}
    onType={onEmail}
  />
);

export function SignInForm({ email, onEmail, isMoved, ...steps }: Steps & Typed) {
  const [password, setPassword] = useState('');
  const [isSending, setIsSending] = useState(false);
  const forgot = async () => {
    steps.say({});
    setIsSending(true);
    const step = await sendResetLink(email.trim());
    setIsSending(false);
    steps.follow(step);
  };
  return (
    <>
      <StepForm
        steps={steps}
        button="Sign In"
        busy="Signing in..."
        take={() => signInWithPassword(email.trim(), password, steps.askRestore)}
      >
        <EmailField email={email} onEmail={onEmail} />
        <Field
          label="Password"
          type="password"
          placeholder="Password"
          isFirst={isMoved && email !== ''}
          fills="current-password"
          text={password}
          onType={setPassword}
        />
      </StepForm>
      <div className={css['forgot']}>
        <button
          type="button"
          className={css['link']}
          disabled={isSending}
          onClick={() => void forgot().catch(reportError)}
        >
          Forgot password?
        </button>
      </div>
    </>
  );
}

export function SignUpForm({ email, onEmail, name, onName, isMoved, ...steps }: Steps & Typed) {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  useUnsaved('sign up', name + email + password + again !== '');
  const take = async () =>
    password === again
      ? createAccount({ name: name.trim(), email: email.trim(), password }, steps.askRestore)
      : MISMATCH;
  return (
    <StepForm steps={steps} button="Create Account" busy="Creating account..." take={take}>
      <Field label="Display Name" placeholder="Ms. Brown" fills="name" text={name} onType={onName} />
      <EmailField isFirst={isMoved} email={email} onEmail={onEmail} />
      <NewPassword
        label="Password"
        placeholder={`At least ${SHORTEST} characters`}
        text={password}
        onType={setPassword}
      />
      <NewPassword label="Confirm Password" placeholder="Confirm password" text={again} onType={setAgain} />
    </StepForm>
  );
}

/** After a password reset link. */
export function NewPasswordForm(steps: Steps) {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  useUnsaved('new password', password + again !== '');
  const take = async () => (password === again ? saveNewPassword(password) : MISMATCH);
  return (
    <StepForm steps={steps} button="Save New Password" busy="Saving..." take={take}>
      <h2 className={css['heading']}>Choose a New Password</h2>
      <NewPassword
        isFirst
        label="New Password"
        placeholder={`At least ${SHORTEST} characters`}
        text={password}
        onType={setPassword}
      />
      <NewPassword label="Confirm New Password" placeholder="Confirm new password" text={again} onType={setAgain} />
    </StepForm>
  );
}

function NewPassword(props: {
  readonly isFirst?: boolean;
  readonly label: string;
  readonly placeholder: string;
  readonly text: string;
  readonly onType: (text: string) => void;
}) {
  return <Field type="password" fills="new-password" minLength={SHORTEST} {...props} />;
}
