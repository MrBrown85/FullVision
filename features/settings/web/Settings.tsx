import { useEffect, useRef } from 'react';
import { readAccount } from '../../../data-api/account.ts';
import { watchAccount } from '../../../data-api/accountChanges.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { DeleteAccount } from './DeleteAccount.tsx';
import { EmailForm, NameForm, PasswordForm, PasswordLink } from './forms.tsx';
import css from './Settings.module.css';

/** The teacher's own name, email and password. */
export function Settings(props: {
  readonly privacyPage: string;
  /** Asks, then deletes the account. Why it was not done, or ''. */
  readonly onDelete: () => Promise<string>;
}) {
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
            <a href={props.privacyPage}>Privacy Policy</a>
          </p>
          <DeleteAccount onDelete={props.onDelete} />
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
