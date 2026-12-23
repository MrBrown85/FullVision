// The teacher's sentence starters: finding one, what it sets, and making one from a note.
import type { Starter, Tag } from '../../../data-api/observations.ts';
import type { Student } from '../../../data-api/students.ts';
import { contextName } from './kinds.ts';
import { folded } from './search.ts';
import { parsed } from './shorthand.ts';

/** Those with the words in them, the ones with a word that starts so first. */
export function startersLike(sought: string, starters: readonly Starter[]): readonly Starter[] {
  const start = folded(sought);
  if (!start) return sought ? [] : starters;
  const leads = ({ text }: Starter) => text.split(/\s+/).some(word => folded(word).startsWith(start));
  const likely = starters.filter(({ text }) => folded(text).includes(start));
  return [...likely.filter(leads), ...likely.filter(starter => !leads(starter))];
}

/** "Small group · Collaboration": what it sets besides its words and its type. */
export const setsWords = ({ context, tags }: Starter): string =>
  [context && contextName(context), ...tags.map(({ name }) => name)].filter(Boolean).join(' · ');

export const holds = (text: string, sentence: string): boolean => folded(text).includes(folded(sentence));

/** The starter a note was written from, if its sentence is still there. */
export function starterIn(text: string, sentence: string | null, starters: readonly Starter[]): Starter | null {
  if (!sentence || !holds(text, sentence)) return null;
  return starters.find(starter => starter.text === sentence) ?? null;
}

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The note as a sentence for anyone: without the names of the students it is about, or its shorthand. */
export function starterFrom(
  text: string,
  about: readonly Student[],
  tags: readonly Tag[],
  everyone: readonly Student[] = [],
): ReturnType<typeof parsed> {
  const note = parsed(text, tags, everyone);
  const names = [...about, ...note.students]
    .flatMap(({ name, shortName }) => [name, shortName])
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (!names.length) return note;
  const isName = new RegExp(`(^|[^\\p{L}\\d])@?(?:${names.map(escaped).join('|')})(?:['’]s)?(?![\\p{L}\\d])`, 'giu');
  const bare = note.text
    .replace(isName, '$1')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:!?])(?!\w)/g, '$1')
    .replace(/^[\s,.;:-]+/, '')
    .trim();
  return { ...note, text: bare.charAt(0).toUpperCase() + bare.slice(1) };
}
