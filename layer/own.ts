// What is a teacher's own and in no class: their sentence starters, the sentences they keep for reports, their words for a
// competency's levels, and how they like a screen. It is kept as a class's things are, in a place under the teacher's own
// id, so it is there with no internet and on every device.
import type { Json } from './change.ts';
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { ClassId, SentenceId, StarterId, TeacherId } from './ids.ts';
import { slotId } from './slot.ts';
import { editsOf } from './things.ts';
import type { Thing, Things } from './things.ts';
import { madeAt } from './view.ts';
import { newestFirst } from './when.ts';

type Starter = Omit<Thing<'starter'>, 'position'>;
type Sentence = Thing<'sentence'>;
type Written<T> = Partial<T> & { readonly words: string };

interface Own {
  /** In the teacher's order. */
  starters(): readonly Starter[];
  /** At the end. Null, and nothing is done: it has no words. */
  addStarter(
    starter: Written<Omit<Fields<'starter'>, 'position'>>,
  ): { readonly id: StarterId; readonly change: string } | null;
  /** Null, and nothing is done: it would have no words. */
  setStarter(id: StarterId, puts: Partial<Omit<Fields<'starter'>, 'position'>>): string | null;
  /** Down this many places, or up when it is less than 0. */
  moveStarter(id: StarterId, by: number): string;
  removeStarter(id: StarterId): string;
  /** How many observations began with each, in every class. Rejects when there is no answer. */
  uses(): Promise<Readonly<Record<StarterId, number>>>;
  /** The last kept first. */
  sentences(): readonly Sentence[];
  /** Null, and nothing is done: it has no words. */
  keepSentence(sentence: Written<Fields<'sentence'>>): { readonly id: SentenceId; readonly change: string } | null;
  setSentence(id: SentenceId, puts: Partial<Fields<'sentence'>>): string;
  dropSentence(id: SentenceId): string;
  putBackSentence(id: SentenceId): string;
  /** The teacher's words for one level of a competency, by the name the page gives it. Null: none. */
  wording(key: string, level: number): string | null;
  setWording(key: string, level: number, words: string | null): string;
  /** Null: never chosen. */
  choice(key: string): Json;
  choose(key: string, put: Json): string;
}

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
  readonly teacher: TeacherId;
  readonly uses: Own['uses'];
  readonly newId: () => string;
}

type Sentences = Pick<Own, 'sentences' | 'keepSentence' | 'setSentence' | 'dropSentence' | 'putBackSentence'>;
function sentencesIn(
  { changes, things, newId }: Pick<Needs, 'changes' | 'things' | 'newId'>,
  place: ClassId,
): Sentences {
  return {
    sentences: () =>
      things
        .list(place, 'sentence')
        .map(sentence => ({ sentence, at: madeAt(changes.read(place, `sentence/${sentence.id}`)) }))
        .sort((one, other) => newestFirst(one.at, other.at))
        .map(({ sentence }) => sentence),
    keepSentence(sentence) {
      if (!sentence.words.trim()) return null;
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a sentence
      const id = newId() as SentenceId;
      return { id, change: changes.add(place, editsOf('sentence', id, { here: true, ...sentence })) };
    },
    setSentence: (id, puts) => things.set(place, 'sentence', id, puts),
    dropSentence: id => things.remove(place, 'sentence', id),
    putBackSentence: id => things.putBack(place, 'sentence', id),
  };
}

export function openOwn({ changes, things, teacher, uses, newId }: Needs): Own {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a teacher's own place goes by the teacher's id
  const place = teacher as string as ClassId;
  const starters = (): readonly Thing<'starter'>[] => things.list(place, 'starter');
  const wordingId = (key: string, level: number): string => slotId('wording', teacher, key, level);
  const choiceId = (key: string): string => slotId('preference', teacher, key);
  return {
    uses,
    starters: () => starters().map(({ position: _position, ...starter }) => starter),
    addStarter(starter) {
      if (!starter.words.trim()) return null;
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a starter
      const id = newId() as StarterId;
      const position = Math.max(-1, ...starters().map(each => each.position)) + 1;
      return { id, change: changes.add(place, editsOf('starter', id, { here: true, ...starter, position })) };
    },
    setStarter: (id, puts) =>
      puts.words !== undefined && !puts.words.trim() ? null : things.set(place, 'starter', id, puts),
    moveStarter(id, by) {
      const ids = starters().map(each => each.id);
      const at = ids.indexOf(id);
      const rest = ids.filter(each => each !== id);
      const to = Math.min(Math.max(at + by, 0), rest.length);
      const order = at < 0 ? ids : [...rest.slice(0, to), id, ...rest.slice(to)];
      return changes.add(
        place,
        order.flatMap((each, position) => editsOf('starter', each, { position })),
      );
    },
    removeStarter: id => things.remove(place, 'starter', id),
    ...sentencesIn({ changes, things, newId }, place),
    wording: (key, level) =>
      things.list(place, 'wording').find(each => each.key === key && each.level === level)?.words ?? null,
    setWording: (key, level, words) =>
      changes.add(
        place,
        editsOf('wording', wordingId(key, level), { here: true, key, level, words: words?.trim() ? words : null }),
      ),
    choice: key => things.list(place, 'preference').find(each => each.key === key)?.put ?? null,
    choose: (key, put) => changes.add(place, editsOf('preference', choiceId(key), { here: true, key, put })),
  };
}
