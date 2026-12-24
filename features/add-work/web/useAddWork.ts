import type { RefObject } from 'react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import { useUnsaved } from '../../../data-api/useDoor.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { LABELS } from '../model/labels.ts';
import type { Dropped, droppedIn } from './drops.ts';
import { useAdding } from './useAdding.ts';

/** Files given for the class on the page before this one, as `droppedIn` has them. */
export type Handed = {
  readonly files: ReturnType<typeof droppedIn>;
  /** The teacher said it is a scan of the whole pile. */
  readonly isScan: boolean;
} | null;

/** They arrive as if dropped here, once there is a class to match them to. */
function useHanded(
  handed: Handed,
  { page, give, setIsLooking }: ReturnType<typeof useAdding>,
  onScan: (file: File) => void,
): void {
  const [isTaken, setIsTaken] = useState(false);
  const isDue = handed !== null && !isTaken && !page.nobody;
  const take = useEffectEvent((files: readonly Dropped[], isScan: boolean) => {
    const [scan] = files;
    if (isScan && scan) onScan(scan.file);
    else give(files, null);
  });
  useEffect(() => {
    if (!isDue) return;
    const land = async () => {
      setIsTaken(true);
      setIsLooking(true);
      try {
        take(await handed.files, handed.isScan);
      } finally {
        setIsLooking(false);
      }
    };
    land().catch(reportError);
  }, [isDue, handed, setIsLooking]);
}

/** What is on screen now, for a press to ask. The page's blocker takes a new function only a moment after the page is drawn,
 * and a press in that moment would be answered by what was there before. */
function useNow<T>(shown: T): RefObject<T> {
  const now = useRef(shown);
  useLayoutEffect(() => {
    now.current = shown;
  });
  return now;
}

/** The whole of Add Work for the Class: the files, the scan over them, and what leaving now would lose. */
export function useAddWork(first: WorkPlace, handed: Handed) {
  const [scan, setScan] = useState<File | null>(null);
  /** What closing the scan would lose, which Split the Scan says. */
  const [scanLoses, setScanLoses] = useState('');
  const adding = useAdding(first, setScan);
  useHanded(handed, adding, setScan);
  const { box, ask } = useQuestion();
  const chooser = useRef<HTMLDivElement>(null);
  const closeScan = () => {
    flushSync(() => {
      setScan(null);
      setScanLoses('');
    });
    chooser.current?.querySelector('button')?.focus(); // where the scan was chosen
  };
  useUnsaved('add work scan', scan !== null);
  const now = useNow({ isRunning: adding.run.isRunning, scanLoses, loses: adding.page.loses });
  const maySplitClose = async () =>
    !now.current.scanLoses ||
    ask({
      title: LABELS.leaveScan,
      message: now.current.scanLoses,
      yes: LABELS.leave,
      no: LABELS.keepSplitting,
      isDanger: true,
    });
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
      if (now.current.isRunning || !(await maySplitClose())) return false;
      const { loses } = now.current;
      const question = { title: LABELS.leaveTitle, message: loses, yes: LABELS.leave, no: LABELS.keepAdding };
      return !loses || ask({ ...question, isDanger: true });
    },
    /** Whether the browser should ask before the tab closes. */
    isHeld: (): boolean => now.current.isRunning || now.current.scanLoses !== '' || now.current.loses !== '',
  };
}

export type AddWorkState = ReturnType<typeof useAddWork>;
