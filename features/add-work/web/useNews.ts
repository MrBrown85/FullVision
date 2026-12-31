import { useEffect } from 'react';
import { onChange } from '../../../data-api/changes.ts';
import type { Adding } from '../model/run.ts';
import { lookedAgain } from '../model/run.ts';

export type Change = (next: (was: Adding) => Adding) => void;

/** How often to ask about those on their way, in milliseconds. The data layer tells of most answers itself. */
const LOOK_EVERY = 2000;

/** Follows what is on its way. */
export function useNews({ run: { tries } }: Adding, setAdding: Change): void {
  const isWaiting = tries.some(({ upload }) => upload);
  useEffect(() => {
    if (!isWaiting) return;
    const look = () => setAdding(lookedAgain);
    const timer = setInterval(look, LOOK_EVERY);
    const stop = onChange(look);
    return () => {
      clearInterval(timer);
      stop();
    };
  }, [isWaiting, setAdding]);
}
