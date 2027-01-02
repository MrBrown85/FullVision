import { useState } from 'react';
import { Said } from './ChangeForm.tsx';
import css from './Settings.module.css';

/** The last thing in Settings. The question comes first (app/useDeleteAccount.ts). */
export function DeleteAccount({ onDelete }: { readonly onDelete: () => Promise<string> }) {
  const [problem, setProblem] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const press = async () => {
    if (isBusy) return;
    setProblem('');
    setIsBusy(true);
    try {
      setProblem(await onDelete());
    } finally {
      setIsBusy(false);
    }
  };
  return (
    <section className={css['card']} aria-label="Delete Account">
      <Said said={{ problem }} />
      {/* Not `disabled`, which would drop the keyboard's place while it waits. */}
      <button
        type="button"
        className={css['danger']}
        aria-disabled={isBusy}
        onClick={() => void press().catch(reportError)}
      >
        Delete Account
      </button>
    </section>
  );
}
