// The student's name and pronouns, once they have changed since a comment was written. The bank's sentences can be said
// again with the new ones. A sentence of the teacher's is only pointed out.
import type { Context, Facts, Pronouns } from '../../../data-api/commentEngine.ts';
import { commentBank, engine } from '../../../data-api/commentEngine.ts';
import type { CommentRecord } from '../../../data-api/commentSaved.ts';
import { recoverRows } from './recover.ts';
import type { Row } from './rows.ts';

const PARTS = ['subj', 'obj', 'poss', 'refl', 'verb', 'capSubj'] as const;

const sayingOf = (pronouns: Pronouns): string => PARTS.map(part => pronouns[part] ?? '').join('/');
export const isSamePronouns = (one: Pronouns, other: Pronouns): boolean => sayingOf(one) === sayingOf(other);

const wordsOf = ({ subj, obj, poss, refl }: Pronouns): string[] => [subj, obj, poss, refl ?? ''].filter(Boolean);

const holdsWord = (text: string, words: readonly string[]): boolean =>
  words.some(word => new RegExp(`(^|[^A-Za-z])${word}($|[^A-Za-z])`, 'i').test(text));

/** Reads the facts with the pronouns and the name a comment was written with, in place of the student's now. */
export type ReadAs = (facts: Facts) => Context;

const factsWith = (facts: Facts, { refl = '', ...pronouns }: Pronouns, name: string | null): Facts => ({
  ...facts,
  pronouns: { ...pronouns, refl, onFile: true },
  pronounsOnFile: true,
  ...(name && { name }),
});

/** The rows with every bank sentence said for the student as they are now. Only its name and pronouns change: a sentence
    is filled again with the marks it was written with. */
export function saidNow(rows: readonly Row[], now: Context, was: Context): readonly Row[] {
  const { CommentRealiser, tokensOf } = engine();
  const [who, whoWas] = [now._who, was._who];
  if (!who || !whoWas) return rows;
  return rows.map(row => {
    const { sentence, spoken } = row;
    if (row.isEdited || row.isKept || row.isClassLine || !sentence || !spoken) return row;
    const values = commentBank().valuesIn(sentence, row.text);
    const isTitle = (slot: string) => slot in CommentRealiser.TITLE_SLOTS;
    const written = CommentRealiser.tokens(sentence.text, (slot: string) => {
      const value = String(values?.[slot] ?? '');
      return isTitle(slot) ? value.replace(/^[“"]|[”"]$/g, '') : value;
    });
    const reads = (named: boolean) => CommentRealiser.render(written, whoWas, { named }) === row.text;
    if (values && (reads(true) || reads(false))) return { ...row, spoken: { ...spoken, who, toks: written } };
    // Too short to read back: its parts are today's, and only used when they are what it was made from.
    if (!spoken.toks) return row;
    const isAsMade = JSON.stringify(tokensOf(sentence, was)) === JSON.stringify(spoken.toks);
    return { ...row, spoken: { ...spoken, who, toks: isAsMade ? tokensOf(sentence, now) : spoken.toks } };
  });
}

/** How many of a comment's sentences are the bank's, word for word, with these pronouns. */
const bankCount = (text: string, context: Context): number =>
  recoverRows(text, context, null).filter(row => row.sentence && !row.isEdited && row.spoken?.toks).length;

/** The pronouns a comment was written with, when they aren't the student's now. The record says, while the words are the
    ones it was kept with. Otherwise it is the set that finds more of the bank's sentences in it. */
export function writtenWith(text: string, facts: Facts, record: CommentRecord | null, readAs: ReadAs): Pronouns | null {
  const now = facts.pronouns;
  const plain = text.replace(/\s+/g, ' ').trim();
  const kept = record?.pronouns?.subj ? record.pronouns : null;
  if (kept && record?.sentences?.map(each => each.text).join(' ') === plain)
    return isSamePronouns(kept, now) ? null : kept;
  const usual = ['he/him', 'she/her', 'they/them'].map(engine().pronounsFrom);
  const others = [...(kept ? [kept] : []), ...usual].filter(
    set =>
      !isSamePronouns(set, now) &&
      holdsWord(
        plain,
        wordsOf(set).filter(word => !wordsOf(now).includes(word)),
      ),
  );
  if (!others.length) return null;
  let most = bankCount(plain, readAs(facts));
  let best: Pronouns | null = null;
  for (const set of others) {
    const count = bankCount(plain, readAs(factsWith(facts, set, null)));
    if (count > most) [best, most] = [set, count];
  }
  return best;
}

/** The facts as they were when the comment was written. */
export const factsThen = factsWith;

/** Every pronoun word the student's own aren't, so one from any set they have had is caught. "It" is in most sentences
    about a thing, so it counts only when it was the student's. */
export function wordsGone(now: Pronouns, was: Pronouns): readonly string[] {
  const { PRONOUN_SETS } = engine().ReportBlocks;
  const own = [...wordsOf(now), ...(PRONOUN_SETS[now.subj] ?? [])];
  const all = Object.entries(PRONOUN_SETS)
    .filter(([subject]) => subject !== 'it' || was.subj === 'it')
    .flatMap(([subject, words]) => [subject, ...words]);
  return [...new Set([...all, ...wordsOf(was)])].filter(word => !own.includes(word));
}

/** Whether to say Pronouns changed beside a sentence: one of the teacher's that still holds an old word. */
export function isPronounNoted(row: Row, facts: Facts, record: CommentRecord | null): boolean {
  const was = record?.pronouns;
  if (!was?.subj || isSamePronouns(was, facts.pronouns)) return false;
  if (!(row.isEdited || row.isEarlier) || row.isClassLine || record?.pronoun_ok?.includes(row.text)) return false;
  return holdsWord(row.text, wordsGone(facts.pronouns, was));
}

const nameIn = (name: string): RegExp =>
  new RegExp(`(^|[^\\p{L}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'gu');

/** The name a comment was written with, when the student goes by another now. */
export const nameThen = (facts: Facts, record: CommentRecord | null): string | null =>
  record?.name && record.name !== facts.name ? record.name : null;

export const holdsName = (text: string, name: string): boolean => nameIn(name).test(text);

export const renamed = (text: string, was: string, now: string): string =>
  text.replace(nameIn(was), (_, before: string) => before + now);

/** Rows whose words no longer say the old name are about the student as they are now, so a sentence the comment gives the
    name to gets the new one. */
export function underNewName(
  rows: readonly Row[],
  { facts, saved, context: { _who: who } }: { facts: Facts; saved: { record: CommentRecord | null }; context: Context },
): readonly Row[] {
  const was = nameThen(facts, saved.record);
  if (!was || !who) return rows;
  return rows.map(row => (row.spoken && !holdsName(row.text, was) ? { ...row, spoken: { ...row.spoken, who } } : row));
}
