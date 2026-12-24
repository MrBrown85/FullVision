import type { MouseEvent, ReactNode } from 'react';
import { leaveDemo, signOut } from '../data-api/account.ts';
import { resetDemo } from '../data-api/open.ts';
import { agreeToClose } from '../data-api/closing.ts';
import { hasUnsaved } from '../data-api/saving.ts';
import { useQuestion } from '../ui/useQuestion.tsx';
import { goOut } from './goOut.ts';
import { SIGN_IN_PAGE } from './pages.ts';

/** The question before what was typed is lost. */
export const TYPED = 'What you typed isn’t saved yet. If you leave now, it will be lost.';

const goToSignIn = async () => {
  location.assign(SIGN_IN_PAGE);
  return null;
};

/** Signing out, signing in again, going to today's FullVision, leaving Demo Mode and resetting it. Each asks before anything is lost;
    `box` is the question. The page takes no typing (`onLeaving`) until a leave has an answer, nor while the browser
    goes. */
export function useLeaving(onLeaving: (isLeaving: boolean) => void): {
  readonly box: ReactNode;
  readonly signOut: () => void;
  readonly signIn: () => void;
  /** A press on the link to today's FullVision. */
  readonly goToToday: (event: MouseEvent<HTMLAnchorElement>) => void;
  readonly leaveDemo: (address: string) => void;
  readonly resetDemo: () => void;
} {
  const { box, ask } = useQuestion();
  const setIsLeaving = (isLeaving: boolean) => {
    agreeToClose(isLeaving);
    onLeaving(isLeaving);
  };
  const mayLoseTyped = async (title: string, yes: string) =>
    !hasUnsaved() || ask({ title, message: TYPED, yes, isDanger: true });
  const leave = async (title: string, yes: string, go: (force: boolean) => Promise<string | null>) => {
    if (!(await mayLoseTyped(title, yes))) return;
    setIsLeaving(true);
    try {
      const lost = await go(false);
      if (!lost) return;
      setIsLeaving(false);
      if (!(await ask({ title, message: lost, yes, isDanger: true }))) return;
      setIsLeaving(true);
      await go(true);
    } catch (error) {
      setIsLeaving(false);
      throw error;
    }
  };
  const reset = async () => {
    const message = 'All classes are deleted and the sample Science 8 class is restored. This cannot be undone.';
    if (await ask({ title: 'Reset Demo Data', message, yes: 'Reset', isDanger: true })) await resetDemo();
  };
  return {
    box,
    signOut: () => void leave('Unsaved Changes', 'Sign Out Anyway', signOut).catch(reportError),
    signIn: () => void leave('Unsaved Changes', 'Sign In', goToSignIn).catch(reportError),
    goToToday: event =>
      goOut(event, async () => {
        const isLeaving = await mayLoseTyped('Unsaved Changes', 'Leave Anyway');
        agreeToClose(isLeaving);
        return isLeaving;
      }),
    leaveDemo: address =>
      void leave('Unsent Changes', 'Leave Demo Mode', force => leaveDemo(address, force)).catch(reportError),
    resetDemo: () => void reset().catch(reportError),
  };
}
