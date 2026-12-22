import type { ReactNode } from 'react';
import { leaveDemo, signOut } from '../data-api/account.ts';
import { resetDemo } from '../data-api/open.ts';
import { useQuestion } from '../ui/useQuestion.tsx';

/** Signing out, leaving Demo Mode and resetting it. Each asks before anything is lost; `box` is the question. */
export function useLeaving(): {
  readonly box: ReactNode;
  readonly signOut: () => void;
  readonly leaveDemo: (address: string) => void;
  readonly resetDemo: () => void;
} {
  const { box, ask } = useQuestion();
  const leave = async (title: string, yes: string, go: (force: boolean) => Promise<string | null>) => {
    const lost = await go(false);
    if (lost && (await ask({ title, message: lost, yes, isDanger: true }))) await go(true);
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
