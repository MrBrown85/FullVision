import { useEffect, useRef } from 'react';
import { readAccount } from '../../../data-api/account.ts';
import { watchAccount } from '../../../data-api/accountChanges.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { EmailForm, NameForm, PasswordForm, PasswordLink } from './forms.tsx';
import css from './Settings.module.css';

/** The teacher's own name, email and password. */
export function Settings({ privacyPage }: { readonly privacyPage: string }) {
  const account = useDoor(readAccount);
  const title = useRef<HTMLHeadingElement>(null);
  // The account menu that opened the page is gone, and the keyboard's place with it.
  useEffect(() => title.current?.focus(), []);
  useEffect(watchAccount, []);
  return (
    <div className={css['settings']}>
      <h1 ref={title} tabIndex={-1} className={css['title']}>
        Settings
      </h1>
      {account ? (
        <>
          <NameForm name={account.name} />
          <EmailForm email={account.email} newEmail={account.newEmail} />
          <PasswordForm email={account.email} />
          <PasswordLink email={account.email} />
          <p className={css['card']}>
            <span>
              To delete your account, write to <a href="mailto:colin.brown04@gmail.com">colin.brown04@gmail.com</a>. The{' '}
              <a href={privacyPage}>Privacy Policy</a> says what happens then.
            </span>
          </p>
        </>
      ) : (
        <p>
          A signed-in teacher changes their name, email and password here. Demo Mode has no account, so there is nothing
          to change.
        </p>
      )}
    </div>
  );
}
