// What a teacher sees: the server's copy of a mark with this device's waiting changes laid over it, oldest first. The
// database settles the same edits by the same rules (database/functions/mark-stand.sql); here every waiting change is
// newer than the copy under it, so laying them in order is enough.
import { isAlike, isSame, markKey, partKey, placeKey } from './change.ts';
import type { Answer, Change, Edit, Held, Json, MarkState, ThingRow } from './change.ts';

const EMPTY: MarkState = { parts: {}, returned: {} };

const SCORES = new Set(['score', 'level', 'line', 'beyond', 'own']);
const WORDS = new Set(['status', 'comment', 'note']);
const COPIED = new Set<string>([...SCORES, 'tick', 'comment', 'quiz', 'remark']);

/** Whether a student is ever given this part. */
export const isEverGiven = (part: string): boolean => COPIED.has(part);

/** What a part holds under this name, or nothing. */
export const fieldIn = (put: Json | undefined, name: string): Json | undefined =>
  typeof put === 'object' && put ? Object.entries(put).find(([key]) => key === name)?.[1] : undefined;

/** Whether a Clear of this kind empties this part. */
export const isCleared = (clear: string, part: string): boolean =>
  SCORES.has(part) || (clear === 'cleared_all' && WORDS.has(part));

/** Whether an edit is a Clear that empties this part. */
export const isClearOf = ({ part: clear }: Edit, part: string): boolean =>
  (clear === 'cleared' || clear === 'cleared_all') && isCleared(clear, part);

/** Whether an edit empties the part instead of filling it. Off and blank are nothing in a mark, and a choice in a thing. */
const isEmpty = (edit: Edit): boolean =>
  edit.put === null ||
  (!('thing' in edit) && (edit.put === false || (typeof edit.put === 'string' && !edit.put.trim())));

function heldIn(edit: Edit): Held {
  if ('thing' in edit) return { part: edit.part, put: edit.put };
  const { student: _student, work: _work, ...held } = edit;
  return held;
}

const without = (parts: MarkState['parts'], drop: (held: Held) => boolean): MarkState['parts'] =>
  Object.fromEntries(Object.entries(parts).filter(([, held]) => !drop(held)));

/** What a student would be given of a mark, in the order the server copies it. Of the notes on a quiz's answers: those on
    the try that was confirmed, and none only for the teacher. */
export function copyOf({ parts }: MarkState): readonly Held[] {
  const confirmed = fieldIn(parts['quiz/']?.put, 'try');
  const isTheirs = ({ try: of, put }: Held): boolean =>
    of !== undefined && of === confirmed && fieldIn(put, 'onlyMe') === false;
  return Object.keys(parts)
    .sort()
    .flatMap(key => parts[key] ?? [])
    .filter(held => isEverGiven(held.part) && (held.part !== 'remark' || isTheirs(held)));
}

/** What the student was asked to do again, while that isn't over. */
export function openRevision({ parts }: MarkState): Json {
  const asked = parts['revision/']?.put ?? null;
  return fieldIn(asked, 'isDone') === false ? asked : null;
}

/** The Note for the Report goes with what the student has, until that is being changed. */
export function withNote(mark: MarkState): MarkState {
  const { note: _was, ...returned } = mark.returned;
  if (!returned.given || !isAlike(returned.given, copyOf(mark))) return mark;
  const note = mark.parts['note/']?.put;
  return { ...mark, returned: { ...returned, ...(typeof note === 'string' && { note }) } };
}

function layReturn(mark: MarkState, isReturn: boolean): MarkState {
  const { given } = mark.returned;
  if (isReturn) return withNote({ ...mark, returned: { ...mark.returned, given: copyOf(mark) } });
  if (!given && !mark.parts['revision/']) return mark;
  // Taken back, what they were asked to do again is off with it.
  const parts = openRevision(mark) ? without(mark.parts, ({ part }) => part === 'revision') : mark.parts;
  return { ...mark, parts, returned: given ? { before: given } : {} };
}

/** A mark with one edit laid over it. */
export function layEdit(mark: MarkState, edit: Edit): MarkState {
  const held = heldIn(edit);
  if (held.part === 'return') return layReturn(mark, held.put === true);
  if (held.part === 'cleared' || held.part === 'cleared_all') {
    return held.put === true ? { ...mark, parts: without(mark.parts, each => isCleared(held.part, each.part)) } : mark;
  }
  const key = partKey(held);
  const parts = isEmpty(edit) ? without(mark.parts, each => partKey(each) === key) : { ...mark.parts, [key]: held };
  return held.part === 'note' ? withNote({ ...mark, parts }) : { ...mark, parts };
}

/** One mark as the teacher sees it. */
export const layMark = (key: string, stored: MarkState | undefined, waiting: readonly Change[]): MarkState =>
  waiting
    .flatMap(change => change.shows)
    .filter(edit => placeKey(edit) === key)
    .reduce(layEdit, stored ?? EMPTY);

/** The parts an edit is about to change, each as an edit of its own with what is there now. */
export function touchedBy(mark: MarkState, edit: Edit): readonly { edit: Edit; was: Json }[] {
  if (edit.part === 'return') return [];
  if ('thing' in edit || (edit.part !== 'cleared' && edit.part !== 'cleared_all')) {
    // Emptied is one thing, however it was asked for: Undo goes by what the part then holds.
    return [{ edit: isEmpty(edit) ? { ...edit, put: null } : edit, was: mark.parts[partKey(edit)]?.put ?? null }];
  }
  const { student, work, part } = edit;
  return Object.values(mark.parts)
    .filter(held => isCleared(part, held.part))
    .map(held => ({ edit: { ...held, student, work, put: null }, was: held.put }));
}

/** Whether an edit changes anything a teacher sees. */
export const movesIt = (mark: MarkState, edit: Edit): boolean =>
  touchedBy(mark, edit).some(({ edit: { put }, was }) => !isSame(put, was));

/** When a thing was made, by the server's clock. Null: it isn't sent yet, or its time isn't kept. */
export function madeAt({ parts }: MarkState): string | null {
  const at = parts['madeAt/']?.put;
  return typeof at === 'string' ? at : null;
}

/** A thing as this device keeps it. `here` is whether it isn't deleted. */
export function keptThing({ goneAt, madeAt, fields }: ThingRow): MarkState {
  const all = { ...fields, goneAt: goneAt ?? null, madeAt: madeAt ?? null, here: goneAt === undefined };
  const held = Object.entries(all).flatMap(([part, put]) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a row's own fields, by their names
    put === null ? [] : [{ part, put } as Held],
  );
  return { parts: Object.fromEntries(held.map(each => [partKey(each), each])), returned: {} };
}

/** The server's copy after an answer: the marks and things it names, changed. */
export function mergeNews(
  stored: Readonly<Record<string, MarkState>>,
  { whole, marks, returns, things }: Answer,
): Readonly<Record<string, MarkState>> {
  const base = whole ? {} : stored;
  const changed: Record<string, MarkState> = {};
  for (const row of things) changed[`${row.thing}/${row.id}`] = keptThing(row);
  for (const { student, work, firstDay, parts } of marks) {
    const mark = base[markKey({ student, work })] ?? EMPTY;
    const edits = parts.map(({ put = null, ...of }) => ({ ...of, put, student, work }));
    changed[markKey({ student, work })] = {
      ...edits.reduce(layEdit, mark),
      returned: mark.returned,
      ...(firstDay && { firstDay }),
    };
  }
  for (const { student, work, ...returned } of returns) {
    const key = markKey({ student, work });
    changed[key] = { ...(changed[key] ?? base[key] ?? EMPTY), returned };
  }
  return whole ? changed : { ...base, ...changed };
}
