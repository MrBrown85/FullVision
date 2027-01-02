import type { ReactNode } from 'react';
import { deleteAccount, deletionWords } from '../data-api/account.ts';
import { agreeToClose } from '../data-api/closing.ts';
import { hasUnsaved } from '../data-api/saving.ts';
import { useQuestion } from '../ui/useQuestion.tsx';
import { TYPED } from './useLeaving.ts';

const DELETE = 'Delete Account';

/** Delete Account: `box` is its question, and `remove` asks it. `remove` answers with why it was not done: '' when it was, or
    when they chose Cancel. The page takes no typing (`onLeaving`) while it is done, nor while the browser goes. */
export function useDeleteAccount(onLeaving: (isLeaving: boolean) => void): {
  readonly box: ReactNode;
  readonly remove: () => Promise<string>;
} {
  const { box, ask } = useQuestion();
  const agrees = async (title: string, message: string) => ask({ title, message, yes: DELETE, isDanger: true });
  const go = async (force: boolean) => {
    agreeToClose(true);
    onLeaving(true);
    let isGone = false;
    try {
      const done = await deleteAccount(force);
      isGone = !done.lost && !done.problem;
      return done;
    } finally {
      // Once it is done the browser is on its way to the sign-in page.
      if (!isGone) {
        agreeToClose(false);
        onLeaving(false);
      }
    }
  };
  const remove = async (): Promise<string> => {
    if (!(await agrees(DELETE, deletionWords()))) return '';
    if (hasUnsaved() && !(await agrees('Unsaved Changes', TYPED))) return '';
    const { lost, problem } = await go(false);
    if (!lost) return problem ?? '';
    return (await agrees('Unsaved Changes', lost)) ? ((await go(true)).problem ?? '') : '';
  };
  return { box, remove };
}
