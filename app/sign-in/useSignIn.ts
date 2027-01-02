import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { startPage } from '../../data-api/phoneApp.ts';
import type { AskRestore, SignInLink, SignInStep } from '../../data-api/signIn.ts';
import { arrive } from '../../data-api/signIn.ts';
import { useQuestion } from '../../ui/useQuestion.tsx';
import { forgetLink, LINK, WANTS_SIGN_UP } from './link.ts';

export type View = 'signIn' | 'signUp' | 'inbox' | 'newAccount' | 'opening' | 'newPassword';
const FIRST_VIEW: Readonly<Record<SignInLink, View>> = {
  reset: 'newPassword',
  confirm: 'opening',
  google: 'opening',
  apple: 'opening',
  half: 'signIn',
};

const READING_MS = 1200;

function useRestoreQuestion() {
  const { box, ask } = useQuestion();
  const askRestore: AskRestore = date =>
    ask({
      title: 'Restore Account',
      message: `Your account is scheduled for deletion on ${date}. Restore it now?`,
      yes: 'Restore',
      no: 'Continue Deletion',
      mustAnswer: true,
    });
  return { box, askRestore };
}

/** Which part of the sign-in page shows, what it says, and where each step leads. */
export function useSignIn() {
  const [view, setView] = useState<View>(LINK.kind ? FIRST_VIEW[LINK.kind] : WANTS_SIGN_UP ? 'signUp' : 'signIn');
  const [said, setSaid] = useState<Pick<SignInStep, 'problem' | 'news'>>({});
  // Moved on by a step or a link, not by a tab: the cursor goes to what is typed next.
  const [isMoved, setIsMoved] = useState(false);
  const { box, askRestore } = useRestoreQuestion();

  /** Follows a step. True when the page is leaving, so its button stays busy. */
  const follow = (step: SignInStep): boolean => {
    setSaid(step);
    if (step.to === 'inbox' || step.to === 'newAccount' || step.to === 'signIn') {
      setView(step.to);
      setIsMoved(true);
    }
    // A page of its own: the app starts fresh, and nothing typed here stays in memory.
    if (step.to === 'app') setTimeout(() => location.assign(startPage()), step.news ? READING_MS : 0);
    return step.to === 'app' || step.to === 'away';
  };

  const onArrive = useEffectEvent(async () => {
    const step = await arrive(LINK.kind, LINK.hasFailed, askRestore);
    if (LINK.kind) forgetLink(LINK.kind === 'reset' && step.to === 'here');
    // Nothing to say: it must not wipe the answer to something the teacher did meanwhile.
    if (step.to !== 'here' || step.problem) follow(step);
  });
  const hasArrived = useRef(false);
  useEffect(() => {
    if (hasArrived.current) return;
    hasArrived.current = true;
    onArrive().catch(reportError);
  }, []);

  return {
    view,
    isMoved,
    said,
    box,
    askRestore,
    follow,
    say: setSaid,
    show: (next: View, isMove = false) => {
      setSaid({});
      setView(next);
      setIsMoved(isMove);
    },
  };
}
