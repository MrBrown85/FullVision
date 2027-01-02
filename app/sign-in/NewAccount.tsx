import { useState } from 'react';
import { createAppleAccount, leaveApple } from '../../data-api/signIn.ts';
import { Field } from '../../ui/Field.tsx';
import type { Steps } from './forms.tsx';
import { StepForm } from './forms.tsx';
import css from './SignIn.module.css';

/** Back from Apple with no account to open. Nothing is made until they say so: they may have one under another email. */
export function NewAccount({
  name,
  onName,
  ...steps
}: Steps & { readonly name: string; readonly onName: (name: string) => void }) {
  const [isLeaving, setIsLeaving] = useState(false);
  const leave = async () => {
    setIsLeaving(true);
    steps.follow(await leaveApple());
  };
  return (
    <>
      <StepForm
        steps={steps}
        button="Create a New Account"
        busy="Creating account..."
        take={() => createAppleAccount(name.trim(), steps.askRestore)}
      >
        <h2 className={css['heading']}>Create a New Account?</h2>
        <p className={css['text']}>No FullVision account matches this Apple sign-in.</p>
        <Field isFirst label="Display Name" placeholder="Ms. Brown" fills="name" text={name} onType={onName} />
      </StepForm>
      <div className={css['forgot']}>
        <button
          type="button"
          className={css['link']}
          disabled={isLeaving}
          onClick={() => void leave().catch(reportError)}
        >
          I Already Have One
        </button>
      </div>
    </>
  );
}
