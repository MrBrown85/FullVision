import type { Cell } from '../../../../data-api/marks.ts';
import type { GraderTold } from '../../model/act.ts';
import { levelPicked } from '../../model/act.ts';
import type { GraderCard } from '../../model/cards.ts';
import type { GraderShown } from '../../model/grader.ts';
import type { GraderPlace } from '../../model/queue.ts';
import { useSession } from './useListening.ts';

/** The recording that is in, if one is, and what the rubric does with it. */
export function useRecording(
  { isFirst }: GraderPlace,
  shown: GraderShown | null,
  tell: (told: GraderTold | null) => void,
) {
  const next = shown?.cards.findIndex(({ levels }) => !levels.some(({ isChosen }) => isChosen)) ?? -1;
  // At its end the keyboard goes to the first criterion with no level, unless the teacher is typing.
  const listening = useSession(shown?.workCell ?? null, shown?.work?.recording ?? null, isFirst, () => {
    if (next < 0 || document.activeElement?.matches('textarea, input, select')) return;
    document.querySelectorAll<HTMLElement>('[data-keys="card"]')[next]?.focus();
  });
  return {
    listening,
    /** A level pressed, or its number. While a recording plays, the criterion is marked with that moment. */
    pickLevel: (cell: Cell, { rowId, levels }: GraderCard, key: number) => {
      const isCleared = levels.some(level => level.key === key && level.isChosen);
      const said = levelPicked(cell, rowId, key);
      tell(said);
      if (!said) listening?.comments.graded();
      if (!isCleared && !said) listening?.comments.mark(rowId);
    },
  };
}
