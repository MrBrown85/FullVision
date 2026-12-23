import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import type { Telling, UndoOne } from './useTold.ts';

/** "Score cleared", with its Undo, or why nothing was saved. */
export function ToldMessage({ telling, onUndo }: { readonly telling: Telling; readonly onUndo: UndoOne }) {
  const { last, tell } = telling;
  if (!last) return null;
  const { words, lasts, change } = last.told;
  return (
    <UndoMessage
      key={last.key}
      words={words}
      lasts={lasts}
      onUndo={change ? () => onUndo(change) : undefined}
      onGone={() => tell(null)}
    />
  );
}
