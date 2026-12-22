import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { RESEND_WAIT, resendLink, whenConfirmed } from '../../data-api/signIn.ts';
import { Icon } from '../../ui/Icon.tsx';
import type { Steps } from './forms.tsx';
import css from './SignIn.module.css';
import type { View } from './useSignIn.ts';

/** Check Your Inbox: after Create Account, or a sign-in refused because the address isn't confirmed yet. */
export function Inbox(
  props: Steps & {
    readonly email: string;
    readonly wasRefused: boolean;
    readonly show: (view: View, isMove: boolean) => void;
  },
) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const watch = useEffectEvent(() => whenConfirmed(props.askRestore, props.follow));
  useEffect(() => watch(), []);

  return (
    <section className={css['inbox']} aria-labelledby="inbox-title">
      <span className={css['letter']}>
        <Icon name="letter" />
      </span>
      <h2 className={css['heading']} id="inbox-title" ref={heading} tabIndex={-1}>
        Check Your Inbox
      </h2>
      <p className={css['text']}>
        We sent a link to <strong>{props.email}</strong>. Open it on any device and you’ll go straight to your
        gradebook.
      </p>
      <p className={css['small']}>Nothing after a minute? Check your spam folder or send it again.</p>
      <Resend {...props} />
      <div className={css['links']}>
        <button type="button" className={css['link']} onClick={() => props.show('signUp', true)}>
          Use a Different Email
        </button>
        <button type="button" className={css['link']} onClick={() => props.show('signIn', true)}>
          Back to Sign In
        </button>
      </div>
    </section>
  );
}

function Resend({ email, wasRefused, follow, say }: Steps & { readonly email: string; readonly wasRefused: boolean }) {
  const [wait, startWait] = useCountdown(wasRefused ? 0 : RESEND_WAIT);
  const [isSending, setIsSending] = useState(false);
  const send = async () => {
    say({});
    setIsSending(true);
    const step = await resendLink(email);
    setIsSending(false);
    startWait(step.wait);
    follow(step);
  };
  return (
    <button
      type="button"
      className={css['quiet']}
      disabled={isSending || wait > 0}
      onClick={() => void send().catch(reportError)}
    >
      {isSending ? 'Sending...' : wait > 0 ? `Resend Email (${wait})` : 'Resend Email'}
    </button>
  );
}

/** Seconds left, by the clock: a tab in the background or a laptop asleep ticks late or not at all. */
function useCountdown(first: number): readonly [left: number, start: (seconds: number) => void] {
  const [end, setEnd] = useState(() => Date.now() + first * 1000);
  const [left, setLeft] = useState(first);
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(now);
      if (now === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [end]);
  const start = (seconds: number) => {
    setEnd(Date.now() + seconds * 1000);
    setLeft(seconds);
  };
  return [left, start];
}
