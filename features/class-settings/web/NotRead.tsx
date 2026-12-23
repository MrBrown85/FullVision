import { useState } from 'react';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import { readClassAgain } from '../../../data-api/classDetails.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { LABELS } from '../model/labels.ts';
import css from './ClassSettings.module.css';

/** In place of a class that is still loading (no `problem`), or didn't. */
export function NotRead({
  classId,
  problem,
}: {
  readonly classId: ClassId;
  readonly problem: ClassDetails['problem'];
}) {
  const [isTrying, setIsTrying] = useState(false);
  const readAgain = async () => {
    if (isTrying) return;
    setIsTrying(true);
    await readClassAgain(classId).finally(() => setIsTrying(false));
  };
  if (!problem)
    return (
      <p role="status" className={css['line']}>
        {LABELS.loading}
      </p>
    );
  return (
    <div role="alert" className={css['problem']}>
      <p>{LABELS[problem]}</p>
      <button
        type="button"
        className={css['button']}
        aria-disabled={isTrying}
        onClick={() => void readAgain().catch(reportError)}
      >
        {isTrying ? LABELS.tryingAgain : LABELS.tryAgain}
      </button>
    </div>
  );
}
