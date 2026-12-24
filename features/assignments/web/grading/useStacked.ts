import { fitting } from './fitting.ts';

const isTight = (row: Element): boolean =>
  [...row.children].some(column => column.scrollWidth > column.clientWidth + 1);

/** The columns under a row's levels go one under another, each with its level's name, once a word is too long for its
    column: a word is never broken. All of a card's go together. They are marked `data-stacked` (LineRow.module.css). */
export const useStacked = fitting(rows => {
  const cards = [...new Set(rows.map(row => row.closest('[data-grading]')))].map(card => [
    ...(card?.querySelectorAll('[data-columns]') ?? []),
  ]);
  for (const row of cards.flat()) row.removeAttribute('data-stacked');
  const tight = cards.filter(all => all.some(isTight));
  for (const row of tight.flat()) row.setAttribute('data-stacked', '');
});
