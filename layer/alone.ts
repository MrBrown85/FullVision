// A student's own line in a group: words for them alone, beside the group's. They stay with that student and never go to the
// others (docs/decisions/2026-12-29-a-comment-for-one-student-stays-theirs.md). A mark holds one text, the group's words
// and then theirs as a new paragraph, so `wrote` keeps a note by that part's key: `put`, their own, and `from`, the group's.
import { isSame, partKey } from './change.ts';
import type { Held, Json, MarkEdit, MarkState } from './change.ts';
import type { AssessmentId, StudentId } from './ids.ts';
import { whole } from './reads.ts';
import { fieldIn } from './view.ts';

const WORDS = new Set(['comment', 'line', 'beyond']);
const GAP = '\n\n';
type Parts = MarkState['parts'];

/** What one text holds. Null: none. */
export interface Words {
  readonly groups: string | null;
  readonly own: string | null;
}

/** A comment, as against a grade or a status. */
export const isWords = ({ part }: Held): boolean => WORDS.has(part);
const isOfWords = (key: string): boolean => WORDS.has(key.split('/')[0] ?? '');
const notesOn = (parts: Parts) => whole(parts['wrote/']?.put) ?? {};

/** The words in an edit. Blank is none. */
export const wordsIn = (put: Json | undefined): string | null => (typeof put === 'string' && put.trim() ? put : null);

/** The same words in both are said once. */
const joined = ({ groups, own }: Words): string | null =>
  groups !== null && own !== null && groups !== own ? groups + GAP + own : (groups ?? own);

/** Whose the words under this key are. The text can have changed without its note, in an app that knows only the text: what
    still stands of the group's, or of theirs, tells the rest. With neither, all of it is the group's. */
export function wordsOn(parts: Parts, key: string): Words {
  const [text, note] = [wordsIn(parts[key]?.put), notesOn(parts)[key]];
  const [groups, own] = [wordsIn(fieldIn(note, 'from')), wordsIn(fieldIn(note, 'put'))];
  if (text === null || (own === null && groups === null)) return { groups: text, own: null };
  if (text === joined({ groups, own })) return { groups, own };
  if (groups !== null && text.startsWith(groups + GAP)) return { groups, own: text.slice((groups + GAP).length) };
  if (text === own) return { groups: null, own };
  return own !== null && text.endsWith(GAP + own)
    ? { groups: text.slice(0, -(GAP + own).length), own }
    : { groups: text, own: null };
}

/** Whether some of what is under this key is for the student alone. */
export const isAlone = (parts: Parts, key: string): boolean => isOfWords(key) && wordsOn(parts, key).own !== null;

/** Whether the note says that what is there of the group's is the group's, as when the student was last graded with them. */
export function isNotedGroups(parts: Parts, key: string): boolean {
  const from = wordsIn(fieldIn(notesOn(parts)[key], 'from'));
  return from !== null && wordsOn(parts, key).groups === from;
}

/** What puts these words at `at`, with the note on whose they are. `isLeaving`: noted too where all of them are the group's,
    for a student who is graded separately from here on. */
export function saying({ parts }: MarkState, at: Held, words: Words, isLeaving = false): readonly Held[] {
  const key = partKey(at);
  const { [key]: _was, ...rest } = notesOn(parts);
  const isNoted = words.own !== null || (isLeaving && words.groups !== null);
  const notes = isNoted ? { ...rest, [key]: { put: words.own, from: words.groups } } : rest;
  const text: Held = { ...at, put: joined(words) };
  const note: Held = { part: 'wrote', put: Object.keys(notes).length ? notes : null };
  return [...(isSame(parts[key]?.put, text.put) ? [] : [text]), ...(isSame(notesOn(parts), notes) ? [] : [note])];
}

/** Which of these marks' texts, and notes on them, there are. */
export const wordKeys = (...marks: readonly MarkState[]): readonly string[] => [
  ...new Set(marks.flatMap(({ parts }) => [...Object.keys(parts), ...Object.keys(notesOn(parts))]).filter(isOfWords)),
];

/** The note as it `was`, for those of `keys` that Undo has put back as they were: with the words alone, whose they are
    would be lost. What has been noted anew since the press (`left`) stays. */
export function notesBack(
  goal: MarkState,
  { was, left, now }: { readonly was: MarkState; readonly left: MarkState; readonly now: MarkState },
  keys: readonly string[],
): readonly Held[] {
  const [before, made, is] = [notesOn(was.parts), notesOn(left.parts), notesOn(now.parts)];
  const next = { ...notesOn(goal.parts) };
  for (const key of keys) {
    if (!isSame(goal.parts[key]?.put, was.parts[key]?.put) || !isSame(made[key], is[key])) continue;
    delete next[key];
    if (before[key] !== undefined) next[key] = before[key];
  }
  if (isSame(notesOn(goal.parts), next)) return [];
  return [{ part: 'wrote', put: Object.keys(next).length ? next : null }];
}

/** The mark as its group's, without what is for the student alone. */
export function asGroups(mark: MarkState, isGroups: (held: Held) => boolean = () => true): MarkState {
  const parts = Object.entries(mark.parts).flatMap(([key, held]) => {
    if (!isAlone(mark.parts, key) || !isGroups(held)) return [[key, held] as const];
    const { groups } = wordsOn(mark.parts, key);
    return groups === null ? [] : [[key, { ...held, put: groups }] as const];
  });
  return { ...mark, parts: Object.fromEntries(parts) };
}

/** Of a line of theirs, what still stands in the text, word for word, once they were graded on their own. */
export function lineLeft(parts: Parts, key: string): string | null {
  const own = wordsIn(fieldIn(notesOn(parts)[key], 'put'));
  const text = wordsIn(parts[key]?.put) ?? '';
  return own !== null && (GAP + text + GAP).includes(GAP + own + GAP) ? own : null;
}

/** The notes on words, for a class's backup: `wrote` has what Confirm wrote of a quiz too, which stays out of it. */
export function notesKept(parts: Parts): Held | null {
  const notes = Object.entries(notesOn(parts)).filter(([key]) => isOfWords(key));
  return notes.length ? { part: 'wrote', put: Object.fromEntries(notes) } : null;
}

/** The notes on words put under another key as well, from each to each. */
export function notesCarried(parts: Parts, moves: readonly (readonly [from: string, to: string])[]): readonly Held[] {
  const notes = notesOn(parts);
  const own = moves.flatMap(([from, to]) => (isAlone(parts, from) ? [[to, notes[from] ?? null] as const] : []));
  return own.length ? [{ part: 'wrote', put: { ...notes, ...Object.fromEntries(own) } }] : [];
}

type Theirs = MarkState & { readonly student: StudentId };

/** Of the marks of a group as it is made: what those `isNew` to it have, and not everyone in it, is for each of those alone. */
export const notesFor = (
  work: AssessmentId,
  marks: readonly Theirs[],
  isNew: (one: Theirs) => boolean,
): readonly MarkEdit[] =>
  marks.filter(isNew).flatMap(({ student, parts }) => {
    const own = Object.values(parts).filter(held => {
      const { groups } = wordsOn(parts, partKey(held));
      return WORDS.has(held.part) && marks.some(other => wordsOn(other.parts, partKey(held)).groups !== groups);
    });
    const notes = Object.fromEntries(own.map(held => [partKey(held), { put: held.put, from: null }]));
    return own.length ? [{ student, work, part: 'wrote', put: { ...notesOn(parts), ...notes } }] : [];
  });
