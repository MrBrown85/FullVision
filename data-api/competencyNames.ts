// What a competency goes by. Its `name` is the label a teacher reads on a mark; its heading is the one it stands under,
// which lists and columns show.
import type { Fields } from '../layer/fields.ts';

type Named = Pick<Fields<'competency'>, 'name' | 'heading'>;

const MOST_LETTERS = 20;

export const headingOf = ({ name, heading }: Named): string => heading || name;

/** Its heading where there is little room: without what is in brackets, and cut when it is long. */
export function shortHeadingOf(competency: Named): string {
  const whole = headingOf(competency)
    .replaceAll(/\s*\(.*?\)\s*/g, '')
    .trim();
  return whole.length > MOST_LETTERS ? `${whole.slice(0, MOST_LETTERS - 2)}…` : whole;
}
