import { fitting } from './fitting.ts';

const isCut = (name: HTMLElement): boolean => name.scrollWidth > name.clientWidth + 1;
const shorten = (name: HTMLElement): void => name.setAttribute('data-short', '');

/** One bar's names: the chosen one, which shares its place with − and +, and the others. */
function namesIn(bar: HTMLElement) {
  const names = [...bar.querySelectorAll<HTMLElement>('[data-name]')];
  const isChosen = (name: HTMLElement) => name.closest('[aria-pressed]')?.getAttribute('aria-pressed') === 'true';
  return { chosen: names.filter(isChosen), others: names.filter(name => !isChosen(name)) };
}

/** Short level names, PRF for Proficient, only where a whole one would be cut. The chosen level's is short by itself, and
    the others are short together: they are measured once the chosen one is settled, as a short one can take a little of
    their room. A name is marked `data-short` (LevelBar.module.css). */
export const useShortNames = fitting(bars => {
  const all = bars.map(namesIn);
  for (const { chosen, others } of all) for (const name of [...chosen, ...others]) name.removeAttribute('data-short');
  const tight = all.flatMap(({ chosen }) => chosen.filter(isCut));
  tight.forEach(shorten);
  const cut = all.filter(({ others }) => others.some(isCut));
  for (const { others } of cut) others.forEach(shorten);
});
