// Words written for one student of a group alone: to one who is Missing or Excused, or before they were in the group. They
// stay with that student and never go to the others (docs/decisions/2026-12-29-a-comment-for-one-student-stays-theirs.md).
// They sit where the group's would, so `wrote` keeps a note of them by that part's key: `put` as it was written, and `from`,
// the group's words it stands over. Written over since, the words are the group's again and the note counts for nothing.
import { isSame, partKey } from './change.ts';
import type { Held, Json, MarkEdit, MarkState } from './change.ts';
import type { AssessmentId, StudentId } from './ids.ts';
import { whole } from './reads.ts';
import { fieldIn } from './view.ts';

const WORDS = new Set(['comment', 'line', 'beyond']);
type Parts = MarkState['parts'];

/** A comment, as against a grade or a status. */
export const isWords = ({ part }: Held): boolean => WORDS.has(part);
const isOfWords = (key: string): boolean => WORDS.has(key.split('/')[0] ?? '');
const notesOn = (parts: Parts) => whole(parts['wrote/']?.put) ?? {};
const wordsAt = (parts: Parts, key: string): Json => parts[key]?.put ?? null;

/** Whether what is under this key is for the student alone. An empty box is no comment, and nobody's. */
export function isAlone(parts: Parts, key: string): boolean {
  const [note, words] = [notesOn(parts)[key], wordsAt(parts, key)];
  return note !== undefined && words !== null && isOfWords(key) && isSame(fieldIn(note, 'put'), words);
}

/** The mark as its group's: with the group's words, or none, where some are for the student alone. */
export function asGroups(mark: MarkState, isGroups: (held: Held) => boolean): MarkState {
  const under = new Map(groupsUnder(mark).map(held => [partKey(held), held]));
  const parts = Object.entries(mark.parts).flatMap(([key, held]) => {
    if (!isAlone(mark.parts, key) || !isGroups(held)) return [[key, held] as const];
    const groups = under.get(key);
    return groups ? [[key, groups] as const] : [];
  });
  return { ...mark, parts: Object.fromEntries(parts) };
}

/** The notes on words, for a class's backup: `wrote` has what Confirm wrote of a quiz too, which stays out of it. */
export function notesKept(parts: Parts): Held | null {
  const notes = Object.entries(notesOn(parts)).filter(([key]) => isOfWords(key));
  return notes.length ? { part: 'wrote', put: Object.fromEntries(notes) } : null;
}

/** The group's words that this student's own stand over. */
export const groupsUnder = ({ parts }: MarkState): readonly Held[] =>
  Object.entries(notesOn(parts)).flatMap(([key, note]) => {
    const from = isAlone(parts, key) ? fieldIn(note, 'from') : null;
    return from ? [{ ...(parts[key] ?? { part: 'comment' as const }), put: from }] : [];
  });

/** Notes the words under a key as the student's alone, over the group's: `over`, or those that were there. */
export function noted(now: MarkState, was: MarkState, key: string, over?: Json): Held {
  const before = isAlone(was.parts, key) ? (fieldIn(notesOn(was.parts)[key], 'from') ?? null) : wordsAt(was.parts, key);
  const note = { put: wordsAt(now.parts, key), from: over === undefined ? before : over };
  return { part: 'wrote', put: { ...notesOn(now.parts), [key]: note } };
}

/** Takes the note off, or answers with null where there is none. */
export function unnoted({ parts }: MarkState, key: string): Held | null {
  const { [key]: note, ...rest } = notesOn(parts);
  return note === undefined || !isOfWords(key) ? null : { part: 'wrote', put: Object.keys(rest).length ? rest : null };
}

type Theirs = MarkState & { readonly student: StudentId };

/** Of the marks of a group as it is made: what those `isNew` to it have, and not everyone in it, is for each of those alone. */
export const notesFor = (
  work: AssessmentId,
  marks: readonly Theirs[],
  isNew: (one: Theirs) => boolean,
): readonly MarkEdit[] =>
  marks.filter(isNew).flatMap(({ student, parts }) => {
    const own = Object.values(parts).filter(
      held => WORDS.has(held.part) && marks.some(other => !isSame(wordsAt(other.parts, partKey(held)), held.put)),
    );
    const notes = Object.fromEntries(own.map(held => [partKey(held), { put: held.put, from: null }]));
    return own.length ? [{ student, work, part: 'wrote', put: { ...notesOn(parts), ...notes } }] : [];
  });
