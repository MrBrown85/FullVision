import type { FormEvent } from 'react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { readAccount } from '../data-api/account.ts';
import { forgetHeldDraft, leaveSignedOut, readHeldDraft, signInAgain } from '../data-api/heldDraft.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { Box } from '../ui/Box.tsx';
import { Field } from '../ui/Field.tsx';
import { UndoMessage } from '../ui/UndoMessage.tsx';
import css from './SessionExpired.module.css';

/** Over any page, when the sign-in runs out while something is half-typed there. */
export function SessionExpired() {
  const held = useDoor(readHeldDraft);
  const [said, setSaid] = useState('');
  if (held?.asks) return <AskPassword onIn={() => setSaid('Session restored.')} />;
  // Over the box the draft may be in, which would otherwise take no press here, or close at one.
  return createPortal(
    <div data-react-aria-top-layer="true">
      {held ? (
        <CopyDraft text={held.text} onCopied={() => setSaid('Draft copied to clipboard.')} />
      ) : (
        said && <UndoMessage key={said} words={said} onGone={() => setSaid('')} />
      )}
    </div>,
    document.body,
  );
}

function CopyDraft({ text, onCopied }: { readonly text: string; readonly onCopied: () => void }) {
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    forgetHeldDraft();
    onCopied();
  };
  return (
    <UndoMessage
      words="Session expired. Copy your draft before it is lost."
      button="Copy Draft"
      lasts={null}
      onUndo={() => void copy().catch(reportError)}
      onGone={forgetHeldDraft}
    />
  );
}

function AskPassword({ onIn }: { readonly onIn: () => void }) {
  const email = useDoor(readAccount)?.email ?? '';
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const signIn = async () => {
    setProblem(undefined);
    setIsBusy(true);
    const why = await signInAgain(password);
    if (!why) return onIn();
    setProblem(why);
    setIsBusy(false);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isBusy) signIn().catch(reportError);
  };
  return (
    <Box title="Session Expired" mustAnswer={isBusy} onClose={leaveSignedOut}>
      <form className={css['form']} noValidate onSubmit={submit}>
        <p>Enter your password to keep working without losing this draft.</p>
        {/* The draft is this teacher's, so it is only to read. */}
        <Field label="Email" type="email" fills="email" text={email} />
        <Field
          label="Password"
          type="password"
          fills="current-password"
          placeholder="Current password"
          isFirst
          problem={problem}
          text={password}
          onType={setPassword}
        />
        <p className={css['note']}>Your draft stays on screen while you reconnect.</p>
        <div className={css['answers']}>
          <button type="button" className={css['no']} disabled={isBusy} onClick={leaveSignedOut}>
            Not now
          </button>
          <button type="submit" className={css['yes']} disabled={isBusy}>
            Continue
          </button>
        </div>
      </form>
    </Box>
  );
}
