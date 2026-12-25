import { useState } from 'react';
import type { AssessmentId, StudentId } from '../../../data-api/ids.ts';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { Adding } from '../model/run.ts';
import { countOf, leftNotIn, paperNow, sendAll } from '../model/send.ts';
import type { Which } from '../model/writes.ts';
import { writesOf } from '../model/writes.ts';
import type { Change } from './useNews.ts';
import type { PagesOf } from './usePages.ts';

interface OnPage {
  readonly places: readonly WorkPlace[];
  readonly adding: Adding;
  readonly pages: PagesOf;
}

/** Pressing Add Work, and what can be pressed once it has run. Nothing else can be changed while it does. */
export function useRun({ places, adding, pages }: OnPage, setAdding: Change) {
  const { box, ask } = useQuestion();
  const [isRunning, setIsRunning] = useState(false);
  const send = async (which: Which) => {
    const writes = writesOf(places, adding, which);
    if (!countOf(writes) || (writes.question && !(await ask({ ...writes.question, isDanger: true })))) return;
    await sendAll(writes, pages, setAdding);
  };
  const press = (which: Which) => {
    if (isRunning) return;
    setIsRunning(true);
    send(which)
      .catch(reportError)
      .finally(() => setIsRunning(false));
  };
  return {
    question: box,
    isRunning,
    addAll: () => press('all'),
    addAgainAll: () => press('again'),
    addAgain: (studentId: StudentId, forId: AssessmentId | null) => press({ studentId, forId }),
    ...finishing(places, setAdding),
  };
}

/** The finishing screen's buttons, each for one student. */
function finishing(places: readonly WorkPlace[], setAdding: Change) {
  return {
    paperNow: (studentId: StudentId) => void paperNow(places, studentId, setAdding).catch(reportError),
    leaveNotIn: (studentId: StudentId) => setAdding(was => leftNotIn(was, studentId)),
  };
}
