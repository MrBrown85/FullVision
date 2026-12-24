const LONGER = 80;

/** Plays an animation, or nothing with Reduce Motion. What it hides is never left hidden: where the page's clock stands
    still it is ended, and a page only busy plays it whole. */
function play(element: Element, frames: Keyframe[], options: KeyframeAnimationOptions): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const animation = element.animate(frames, options);
  let [time, stood] = [document.timeline.currentTime, 0];
  const look = () => {
    if (animation.playState === 'finished') return;
    const now = document.timeline.currentTime;
    stood = now === time ? stood + 1 : 0;
    time = now;
    if (stood > 1) animation.finish();
    else setTimeout(look, LONGER);
  };
  setTimeout(look, Number(options.duration) + LONGER);
}

const GLIDE = 220;

/** Grows from what was pressed (docs/design.md, "Motion"). The page is in its place and takes clicks at once, held out of
    sight, while its card, which is `::before`, grows to it. */
export function growFrom(card: HTMLElement, from: DOMRect): void {
  const to = card.getBoundingClientRect();
  const [across, down] = [from.width / to.width, from.height / to.height];
  const small = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${across}, ${down})`;
  play(card, [{ transform: small }, { transform: 'none' }], {
    duration: GLIDE,
    easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
    pseudoElement: '::before',
  });
  for (const part of card.children) play(part, [{ opacity: 0 }, { opacity: 0 }], { duration: GLIDE });
}

export const fadeIn = (element: Element): void => play(element, [{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
