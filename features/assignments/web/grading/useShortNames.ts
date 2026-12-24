import type { RefObject } from 'react';
import { useLayoutEffect } from 'react';

const isCut = (name: HTMLElement): boolean => name.scrollWidth > name.clientWidth + 1;
const shorten = (name: HTMLElement): void => name.setAttribute('data-short', '');

/** One bar's names: the chosen one, which shares its place with − and +, and the others. */
function namesIn(bar: Element) {
  const names = [...bar.querySelectorAll<HTMLElement>('[data-name]')];
  const isChosen = (name: HTMLElement) => name.closest('[aria-pressed]')?.getAttribute('aria-pressed') === 'true';
  return { chosen: names.filter(isChosen), others: names.filter(name => !isChosen(name)) };
}

/** All the bars asked about, together: measuring each in its turn would lay the page out again for every row of a class.
    The others are measured once the chosen one is settled, as a short one can take a little of their room. */
function fit(bars: Iterable<Element>): void {
  const all = [...bars].filter(bar => bar.isConnected).map(namesIn);
  for (const { chosen, others } of all) for (const name of [...chosen, ...others]) name.removeAttribute('data-short');
  const tight = all.flatMap(({ chosen }) => chosen.filter(isCut));
  tight.forEach(shorten);
  const cut = all.filter(({ others }) => others.some(isCut));
  for (const { others } of cut) others.forEach(shorten);
}

const drawn = new Set<Element>();
/** Before the browser paints what was just drawn. */
function fitSoon(bar: Element): void {
  if (!drawn.size)
    queueMicrotask(() => {
      fit(drawn);
      drawn.clear();
    });
  drawn.add(bar);
}

const resized = new ResizeObserver(entries => fit(entries.map(({ target }) => target)));

/** Short level names, PRF for Proficient, only where a whole one would be cut. The chosen level's is short by itself, and
    the others are short together. A name is marked `data-short` (LevelBar.module.css). */
export function useShortNames(bar: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    if (bar.current) fitSoon(bar.current);
  });
  useLayoutEffect(() => {
    const { current } = bar;
    if (!current) return undefined;
    resized.observe(current);
    return () => resized.unobserve(current);
  }, [bar]);
}
