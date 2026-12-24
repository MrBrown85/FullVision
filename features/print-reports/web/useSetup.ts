import type { ClassId } from '../../../data-api/ids.ts';
import type { SavedSetup } from '../../../data-api/reportSetup.ts';
import { readClassSetup, saveClassSetup } from '../../../data-api/reportSetup.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { readSetup } from '../model/shown.ts';
import type { Undo } from './useUndo.ts';

export interface SetupInUse {
  readonly setup: SavedSetup;
  /** Saves it for the class. `words` name it on Undo (useUndo.ts). */
  readonly change: (next: SavedSetup, words: string, isSmall?: boolean) => void;
}

/** The class's setup, and every change to it. */
export function useSetup(classId: ClassId, { remember }: Undo): SetupInUse {
  const setup = useDoor(() => readSetup(classId));
  const saved = () => readClassSetup(classId).saved;
  return {
    setup,
    change: (next, words, isSmall) => {
      const before = saved();
      saveClassSetup(classId, next);
      const after = JSON.stringify(saved());
      const stands = () => JSON.stringify(saved()) === after;
      remember({ words, stands, takeBack: () => saveClassSetup(classId, before) }, isSmall ? 'small' : undefined);
    },
  };
}
