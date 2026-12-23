import { useSyncExternalStore } from 'react';

const canvas = document.createElement('canvas').getContext('2d');

/** Read once each: they never change, and a class's names are all measured again as a font comes in, perhaps mid-scroll. */
const families = new Map<string, string>();
function familyOf(token: string): string {
  const known = families.get(token) || getComputedStyle(document.documentElement).getPropertyValue(token);
  families.set(token, known);
  return known;
}

/** How wide words are drawn, in pixels, without putting them on the page. */
export function textWidth(words: string, weight: number, size: number, family = '--font-base'): number {
  if (!canvas) return 0;
  canvas.font = `${weight} ${size}px ${familyOf(family)}`;
  return canvas.measureText(words).width;
}

const watchFonts = (tell: () => void) => {
  document.fonts.addEventListener('loadingdone', tell);
  return () => document.fonts.removeEventListener('loadingdone', tell);
};
const fontsIn = () => [...document.fonts].filter(({ status }) => status === 'loaded').length;

/** How many of the page's own fonts are in: words measured before one came are measured again. Counted, since
    `document.fonts` says it has loaded before the first is asked for. */
export const useFontsIn = (): number => useSyncExternalStore(watchFonts, fontsIn);
