import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { LABELS } from '../model/labels.ts';
import { useAdding } from './useAdding.ts';

/** The whole of Add Work for the Class: the files, the scan over them, and what leaving now would lose. */
export function useAddWork(first: WorkPlace) {
  const [scan, setScan] = useState<File | null>(null);
  /** What closing the scan would lose, which Split the Scan says. */
  const [scanLoses, setScanLoses] = useState('');
  const adding = useAdding(first, setScan);
  const { box, ask } = useQuestion();
  const chooser = useRef<HTMLDivElement>(null);
  const closeScan = () => {
    flushSync(() => {
      setScan(null);
      setScanLoses('');
    });
    // Where the scan was chosen.
    chooser.current?.querySelector('button')?.focus();
  };
  const maySplitClose = async () =>
    !scanLoses ||
    ask({ title: LABELS.leaveScan, message: scanLoses, yes: LABELS.leave, no: LABELS.keepSplitting, isDanger: true });
  const { loses } = adding.page;
  return {
    adding,
    scan,
    openScan: setScan,
    closeScan,
    setScanLoses,
    /** Asks first with pieces left. */
    leaveScan: () =>
      void maySplitClose()
        .then(mayClose => (mayClose ? closeScan() : undefined))
        .catch(reportError),
    question: box,
    chooser,
    /** Asked before the page is left, however it is. Never while it is adding. */
    mayLeave: async (): Promise<boolean> => {
      if (adding.run.isRunning || !(await maySplitClose())) return false;
      const question = { title: LABELS.leaveTitle, message: loses, yes: LABELS.leave, no: LABELS.keepAdding };
      return !loses || ask({ ...question, isDanger: true });
    },
    /** Whether the browser should ask before the tab closes. */
    isHeld: adding.run.isRunning || scanLoses !== '' || loses !== '',
  };
}

export type AddWorkState = ReturnType<typeof useAddWork>;
