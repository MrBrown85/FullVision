import { useEffect } from 'react';
import { onChange } from '../../../data-api/changes.ts';
import { studentNamed } from '../model/pile.ts';
import type { Adding } from '../model/run.ts';
import { lookedAgain, runNamed } from '../model/run.ts';

export type Change = (next: (was: Adding) => Adding) => void;

/** How often to ask about those on their way, in milliseconds. The data layer tells of most answers itself. */
const LOOK_EVERY = 2000;

/** Follows what is on its way, and takes the server's id for a new student. */
export function useNews({ run: { tries } }: Adding, setAdding: Change): void {
  const isWaiting = tries.some(({ upload }) => upload);
  useEffect(
    () =>
      onChange(({ moved }) => {
        for (const { from, to } of moved)
          setAdding(({ pile, run }) => ({ pile: studentNamed(pile, from, to), run: runNamed(run, from, to) }));
      }),
    [setAdding],
  );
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
