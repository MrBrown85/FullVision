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
  return (
    <UndoMessage
      key={offer.id ?? offer.words}
      words={offer.words}
      onUndo={offer.id ? takeBack : undefined}
      onGone={drop}
    />
  );
}
