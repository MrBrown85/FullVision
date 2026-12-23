import { useState } from 'react';
import { sendResetLink } from '../../../data-api/signIn.ts';
import type { Answer } from '../model/changes.ts';
import { changeEmail, changeName, changePassword } from '../model/changes.ts';
import { ChangeForm, CheckedField, Said } from './ChangeForm.tsx';
import css from './Settings.module.css';

export function NameForm({ name: now }: { readonly name: string }) {
  const [name, setName] = useState(now);
  return (
    <ChangeForm title="Name" button="Change Name" take={() => changeName(name)}>
      {said => (
        <CheckedField
          at="name"
          said={said}
          label="Display Name"
          placeholder="Ms. Brown"
          fills="name"
          text={name}
          onType={setName}
        />
      )}
    </ChangeForm>
  );
}

export function EmailForm({ email: now, newEmail }: { readonly email: string; readonly newEmail: string }) {
  const [email, setEmail] = useState('');
  const [current, setCurrent] = useState('');
  const take = async () => {
    const answer = await changeEmail(email, current, now);
    if (answer.news) {
      setEmail('');
      setCurrent('');
    }
    return answer;
  };
  return (
    <ChangeForm title="Email" button="Change Email" take={take}>
      {said => (
        <>
          <p>
            You sign in with <strong>{now}</strong>. We’ll email a link to the new address, and nothing changes until
            you open it.
          </p>
          {newEmail && (
            <p className={css['waiting']}>
              Waiting for you to open the link sent to <strong>{newEmail}</strong>. If {now} gets a link too, open both.
              Changing your password cancels this.
            </p>
          )}
          <CheckedField
            at="email"
            said={said}
            label="New Email"
            type="email"
            placeholder="you@school.ca"
            fills="email"
            text={email}
            onType={setEmail}
          />
          <CurrentPassword said={said} text={current} onType={setCurrent} />
        </>
      )}
    </ChangeForm>
  );
}

export function PasswordForm({ email }: { readonly email: string }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const take = async () => {
    const answer = await changePassword(next, again, current);
    if (answer.news) for (const clear of [setCurrent, setNext, setAgain]) clear('');
    return answer;
  };
  const choose = { type: 'password', fills: 'new-password', minLength: 6 } as const;
  return (
    <ChangeForm title="Password" button="Change Password" take={take}>
      {said => (
        <>
          <p>Changing it signs out your other devices.</p>
          {/* Tells a password manager whose password this is. */}
          <input hidden readOnly autoComplete="username" value={email} />
          <CurrentPassword said={said} text={current} onType={setCurrent} />
          <CheckedField
            {...choose}
            at="next"
            said={said}
            label="New Password"
            placeholder="At least 6 characters"
            text={next}
            onType={setNext}
          />
          <CheckedField
            {...choose}
            at="again"
            said={said}
            label="Confirm New Password"
            placeholder="Confirm new password"
            text={again}
            onType={setAgain}
          />
        </>
      )}
    </ChangeForm>
  );
}

function CurrentPassword(props: {
  readonly said: Answer;
  readonly text: string;
  readonly onType: (text: string) => void;
}) {
  return (
    <CheckedField
      at="current"
      label="Current Password"
      type="password"
      placeholder="Current password"
      fills="current-password"
      {...props}
    />
  );
}

/** For a teacher who signs in with Google and has no password, or has forgotten it. */
export function PasswordLink({ email }: { readonly email: string }) {
  const [said, setSaid] = useState<Answer>({});
  const [isBusy, setIsBusy] = useState(false);
  const send = async () => {
    if (isBusy) return;
    setSaid({});
    setIsBusy(true);
    setSaid(await sendResetLink(email));
    setIsBusy(false);
  };
  return (
    <section className={css['card']} aria-label="No Password">
      <p>Do you sign in with Google, or have you forgotten your password? We’ll email you a link to choose one.</p>
      <Said said={said} />
      <button
        type="button"
        className={css['quiet']}
        aria-disabled={isBusy}
        onClick={() => void send().catch(reportError)}
      >
        Email Me a Link
      </button>
    </section>
  );
}
