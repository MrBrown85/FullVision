import type { Undone } from '../../../data-api/undo.ts';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import type { useOffer } from './useOffer.ts';

/** "Score cleared for Mateo Cruz", with its Undo. */
export function OfferMessage(props: {
  readonly offer: ReturnType<typeof useOffer>;
  /** Shows the teacher what came back. */
  readonly onBack: (undone: Undone) => void;
}) {
  const { offer, undo, drop } = props.offer;
  if (!offer) return null;
  const takeBack = () => {
    const undone = undo();
    if (undone) props.onBack(undone);
  };
  const { words, undoes } = offer;
  const key = undoes ? JSON.stringify(undoes) : words;
  return <UndoMessage key={key} words={words} onUndo={undoes ? takeBack : undefined} onGone={drop} />;
}
