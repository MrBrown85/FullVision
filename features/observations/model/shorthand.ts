// The shorthand in the note: @student, #tag, !type and /starter. A student, a tag or a type that names one thing becomes
// a pick, and leaves the words.
import type { ObservationType, Tag } from '../../../data-api/observations.ts';
import type { Student } from '../../../data-api/students.ts';
import { TYPES } from './kinds.ts';
import { folded } from './search.ts';

export interface Token {
  readonly sign: '@' | '#' | '!' | '/';
  /** What follows the sign, so far. */
  readonly sought: string;
  readonly start: number;
  readonly end: number;
}

const SIGNS = ['@', '#', '!', '/'] as const;
const MOST = 8;

/** The shorthand the caret is at the end of. It starts a word: "and/or" has none. */
export function tokenAt(text: string, caret: number): Token | null {
  const start = text.slice(0, caret).search(/\S+$/);
  const word = start < 0 ? '' : text.slice(start, caret);
  const sign = SIGNS.find(each => word.startsWith(each));
  const sought = word.slice(1);
  return !sign || /[@#!/]/.test(sought) ? null : { sign, sought, start, end: caret };
}

/** The tag of that very name, or those with a word that starts with it, the ones whose name does first. With nothing
    sought, the first few. */
export function tagsLike(sought: string, tags: readonly Tag[]): readonly Tag[] {
  const start = folded(sought);
  if (!start) return sought ? [] : tags.slice(0, MOST);
  const exact = tags.filter(({ id, name }) => folded(name) === start || folded(id) === start);
  if (exact.length) return exact;
  const words = ({ id, name }: Tag) => [name, id, ...name.split(/[\s&,/-]+/)];
  const like = tags.filter(tag => words(tag).some(word => folded(word).startsWith(start)));
  const leads = ({ name }: Tag) => folded(name).startsWith(start);
  return [...like.filter(leads), ...like.filter(tag => !leads(tag))];
}

/** The student of that very name, or those with a name that starts with it. With nothing sought, the first few. */
export function studentsLike(sought: string, students: readonly Student[]): readonly Student[] {
  const start = folded(sought);
  if (!start) return sought ? [] : students.slice(0, MOST);
  const exact = students.filter(({ name, shortName, lastName }) =>
    [shortName, name, shortName + lastName].some(each => folded(each) === start),
  );
  if (exact.length) return exact;
  return students.filter(({ name, shortName, lastName }) =>
    [shortName, lastName, name].some(each => folded(each).startsWith(start)),
  );
}

export const typesLike = (sought: string): readonly ObservationType[] =>
  TYPES.map(({ id }) => id).filter(id => !sought || (folded(sought) && id.startsWith(folded(sought))));

interface Picks {
  readonly students: readonly Student[];
  readonly tags: readonly Tag[];
  readonly type: ObservationType | null;
}

/** The one thing a finished word names, or null: nothing, or more than one. */
function namedBy(sign: string, sought: string, tags: readonly Tag[], students: readonly Student[]): Picks | null {
  // A number is not shorthand: "#1" and "!2" stay.
  if (!/^\p{L}/u.test(sought)) return null;
  const likely = sign === '#' ? tagsLike(sought, tags) : [];
  const types = sign === '!' ? typesLike(sought) : [];
  const who = sign === '@' ? studentsLike(sought, students) : [];
  if (who.length + likely.length + types.length !== 1) return null;
  return { students: who, tags: likely, type: types[0] ?? null };
}

/** The words without their shorthand, and what it picked. With no students to pick from, @name stays. */
export function parsed(
  text: string,
  tags: readonly Tag[],
  students: readonly Student[] = [],
): Picks & { readonly text: string } {
  const picked: Tag[] = [];
  const who: Student[] = [];
  let type: ObservationType | null = null;
  const left = text.replace(/(^|\s)([@#!])([^\s@#!/]+)/g, (all: string, before: string, sign: string, word: string) => {
    const sought = word.replace(/[.,;:?)\]]+$/, '');
    const named = namedBy(sign, sought, tags, students);
    if (!named) return all;
    picked.push(...named.tags.filter(tag => !picked.includes(tag)));
    who.push(...named.students.filter(student => !who.includes(student)));
    type = named.type ?? type;
    return before + word.slice(sought.length);
  });
  return { text: tidied(left), students: who, tags: picked, type };
}

const tidied = (text: string): string =>
  text
    .replace(/[ \t]+([.,;:!?])(?!\w)/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^[ \t]+|[ \t]+$/gm, '')
    .trim();

/** The text and its caret, once a word is taken out or a sentence put in. */
export interface Typed {
  readonly text: string;
  readonly caret: number;
}

/** What a space has just finished: the pick, and the text without its word. Null when it names nothing, or two things. */
export function finished(
  text: string,
  caret: number,
  tags: readonly Tag[],
  students: readonly Student[] = [],
): (Picks & { typed: Typed }) | null {
  if (!/\s/.test(text.charAt(caret - 1))) return null;
  const token = tokenAt(text, caret - 1);
  if (!token || token.sign === '/') return null;
  const { text: _, ...picks } = parsed(text.slice(token.start, token.end), tags, students);
  if (!picks.students.length && !picks.tags.length && !picks.type) return null;
  const typed = { text: text.slice(0, token.start) + text.slice(caret), caret: token.start };
  return { ...picks, typed };
}

/** The text without a word a pick was made for, or with a sentence in its place. */
export function replaced(text: string, { start, end }: Pick<Token, 'start' | 'end'>, sentence = ''): Typed {
  const [before, after] = [text.slice(0, start), text.slice(end)];
  if (!sentence) return { text: before + after.replace(/^[ \t]+/, ''), caret: before.length };
  const lead = before && !/\s$/.test(before) ? ' ' : '';
  const tail = after && !/^\s/.test(after) ? ' ' : '';
  const put = lead + sentence + tail;
  return { text: before + put + after, caret: before.length + put.length };
}
