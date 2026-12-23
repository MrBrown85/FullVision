import type { ReactNode } from 'react';
import { leaveDemo, signOut } from '../data-api/account.ts';
import { resetDemo } from '../data-api/open.ts';
import { useQuestion } from '../ui/useQuestion.tsx';

/** Signing out, leaving Demo Mode and resetting it. Each asks before anything is lost; `box` is the question. The page
    takes no typing (`setIsLeaving`) until a leave has an answer, nor while the browser goes. */
export function useLeaving(setIsLeaving: (isLeaving: boolean) => void): {
  readonly box: ReactNode;
  readonly signOut: () => void;
  readonly leaveDemo: (address: string) => void;
  readonly resetDemo: () => void;
} {
  const { box, ask } = useQuestion();
  const leave = async (title: string, yes: string, go: (force: boolean) => Promise<string | null>) => {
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
    leaveDemo: address =>
      void leave('Unsent Changes', 'Leave Demo Mode', force => leaveDemo(address, force)).catch(reportError),
    resetDemo: () => void reset().catch(reportError),
  };
}
