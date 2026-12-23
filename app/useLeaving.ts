import type { ReactNode } from 'react';
import { leaveDemo, signOut } from '../data-api/account.ts';
import { resetDemo } from '../data-api/open.ts';
import { hasUnsaved } from '../data-api/saving.ts';
import { useQuestion } from '../ui/useQuestion.tsx';
import { SIGN_IN_PAGE } from './pages.ts';

const TYPED = 'What you typed isn’t saved yet. If you leave now, it will be lost.';

const goToSignIn = async () => {
  location.assign(SIGN_IN_PAGE);
  return null;
};

/** Signing out, signing in again, leaving Demo Mode and resetting it. Each asks before anything is lost;
    `box` is the question. The page takes no typing (`setIsLeaving`) until a leave has an answer, nor while the browser
    goes. */
export function useLeaving(setIsLeaving: (isLeaving: boolean) => void): {
  readonly box: ReactNode;
  readonly signOut: () => void;
  readonly signIn: () => void;
  readonly leaveDemo: (address: string) => void;
  readonly resetDemo: () => void;
} {
  const { box, ask } = useQuestion();
  const leave = async (title: string, yes: string, go: (force: boolean) => Promise<string | null>) => {
    const mayLose = (message: string) => ask({ title, message, yes, isDanger: true });
    if (hasUnsaved() && !(await mayLose(TYPED))) return;
    setIsLeaving(true);
    try {
      const lost = await go(false);
      if (!lost) return;
      setIsLeaving(false);
      if (!(await mayLose(lost))) return;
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
    leaveDemo: address =>
      void leave('Unsent Changes', 'Leave Demo Mode', force => leaveDemo(address, force)).catch(reportError),
    resetDemo: () => void reset().catch(reportError),
  };
}
