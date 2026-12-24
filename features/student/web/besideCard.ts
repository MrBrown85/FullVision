import type { Place } from '../../../ui/HoverCard.tsx';

const GAP = 10;
const EDGE = 12;

/** Beside what it is about, on the side with more room, and always inside the window. */
export const besideCard: Place = (on, card) => {
  const [width, height] = [card.offsetWidth, card.offsetHeight];
  const right = window.innerWidth - on.right;
  const left = right >= on.left ? on.right + GAP : on.left - GAP - width;
  return {
    left: Math.max(EDGE, Math.min(left, window.innerWidth - width - EDGE)),
    top: Math.max(EDGE, Math.min(on.top, window.innerHeight - height - EDGE)),
  };
};
