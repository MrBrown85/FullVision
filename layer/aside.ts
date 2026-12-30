// A change the server can't take, through no trouble of its own, is set aside: it stays on this device and in sight, the
// rest go in, and it is tried again now and then. What it did may have been done over since, here or on another device, so
// it goes with its own time and never shows over anything newer.
import { isSame, partKey, placeKey, wasAnswered } from './change.ts';
import type { Answer, Change, Edit, Json, MarkState } from './change.ts';
import { isCleared } from './view.ts';

type Marks = Readonly<Record<string, MarkState>>;

/** The database's own trouble: a lost connection, no room, a time limit, a restart. The web server's: its schema on the way. */
const PASSES = /^(08|40|53|55|57|58|XX|PGRST00)/;

/** Whether the server answered that what it was sent is at fault, and not that it is in trouble itself. */
export function isOwnFault(failure: unknown): boolean {
  if (!wasAnswered(failure)) return false;
  const { code, status }: { code: unknown; status?: unknown } = failure;
  return !(Number(status) >= 500 || status === 408 || status === 429 || PASSES.test(String(code)));
}

const IDS = /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/g;

/** What later changes can name only once this one is in: what it makes or puts back, and any row or box within that the
    class doesn't have yet. */
function madeBy({ edits }: Change, marks: Marks): readonly string[] {
  const here = edits.flatMap(edit => ('thing' in edit && edit.part === 'here' && edit.put === true ? [edit.id] : []));
  const known = JSON.stringify(marks);
  const named = JSON.stringify(edits).match(IDS) ?? [];
  return [...new Set([...here, ...named.filter(id => !known.includes(id))])];
}

/** Whether it can't be sent before the other is in. */
const restsOn = ({ undoes, edits }: Change, { id, aside }: Change): boolean => {
  const said = JSON.stringify(edits);
  return undoes === id || Boolean(aside?.makes.some(each => said.includes(each)));
};
export const restsOnAny = (change: Change, others: readonly Change[]): boolean =>
  others.some(other => restsOn(change, other));

const isClear = ({ part }: Edit): boolean => part === 'cleared' || part === 'cleared_all';

export function setAside(change: Change, marks: Marks): Change {
  // A Clear is shown part by part from now on, so each can be marked again.
  const emptied = (clear: Edit): readonly Edit[] =>
    change.touched
      .map(({ edit }) => edit)
      .filter(edit => placeKey(edit) === placeKey(clear) && isCleared(clear.part, edit.part));
  const shows = change.shows.flatMap(edit => (isClear(edit) && edit.put === true ? emptied(edit) : [edit]));
  return { ...change, shows, aside: { covered: {}, makes: madeBy(change, marks) } };
}

/** Of what waits, what can go now and what has to wait for one that is aside. */
export function sortWaiting(waiting: readonly Change[], marks: Marks) {
  const [aside, ready, resting]: [Change[], Change[], Change[]] = [[], [], []];
  for (const change of waiting) {
    if (change.aside) aside.push(change);
    else if (!restsOnAny(change, aside)) ready.push(change);
    else {
      aside.push(setAside(change, marks));
      resting.push(change);
    }
  }
  return { ready, resting };
}

/** Whether the later edit leaves nothing of the earlier one. */
const covers = (later: Edit, earlier: Edit): boolean =>
  placeKey(later) === placeKey(earlier) &&
  (partKey(later) === partKey(earlier) ||
    (isClear(later) &&
      later.put === true &&
      (isClear(earlier) ? later.part === 'cleared_all' : isCleared(later.part, earlier.part))));

const nowIn = (marks: Marks, edit: Edit): Json => marks[placeKey(edit)]?.parts[partKey(edit)]?.put ?? null;

/** Those aside after an answer: `gone`, everything it set having been set again since, here; `moved`, no longer shown where
    something newer stands. `waiting` is everything that waited, oldest first; `landed`, those now in; `marks`, the
    server's copy. */
export function settleAside(waiting: readonly Change[], landed: ReadonlySet<string>, marks: Marks) {
  const [gone, moved]: [Change[], Change[]] = [[], []];
  /** What each part is left at by those aside before, and whether that is still over what it was made over. */
  const left = new Map<string, { readonly put: Json; readonly isNewest: boolean }>();
  waiting.forEach((change, place) => {
    const { aside, edits, shows, touched } = change;
    if (!aside || landed.has(change.id)) return;
    const later = waiting.slice(place + 1).filter(({ id }) => landed.has(id));
    const isUndone = (id: string): boolean => waiting.some(({ undoes }) => undoes === id);
    const covered = Object.fromEntries(
      edits.flatMap((edit, at) => {
        const by = later.filter(each => each.edits.some(one => covers(one, edit))).at(-1)?.id ?? aside.covered[at];
        return by && !isUndone(by) ? [[at, by]] : [];
      }),
    );
    if (edits.length && Object.keys(covered).length === edits.length && !isUndone(change.id))
      return void gone.push({ ...change, aside: { ...aside, covered } });
    const still = shows.filter(edit => {
      const was = touched.find(
        ({ edit: each }) => placeKey(each) === placeKey(edit) && partKey(each) === partKey(edit),
      );
      if (later.some(each => each.shows.some(one => covers(one, edit)))) return false;
      if (!was) return true;
      const key = `${placeKey(edit)} ${partKey(edit)}`;
      const before = left.get(key);
      const isNewest = before && isSame(before.put, was.was) ? before.isNewest : isSame(nowIn(marks, edit), was.was);
      left.set(key, { put: edit.put, isNewest });
      return isNewest;
    });
    if (still.length === shows.length && isSame(covered, aside.covered)) return;
    moved.push({ ...change, shows: still, aside: { ...aside, covered } });
  });
  return { gone, moved };
}

/** Those the server took every part of. */
export const wholeIn = (outcomes: Answer['outcomes']): ReadonlySet<string> =>
  new Set(outcomes.flatMap(outcome => (outcome.is === 'done' && !outcome.passedOver.length ? [outcome.id] : [])));

/** Whether one that was let go is wanted again once this change is undone: its own, or one that covered it. */
export const isLetGoBy = ({ id, aside }: Change, undone: string): boolean =>
  id === undone || Object.values(aside?.covered ?? {}).includes(undone);

/** The same, showing only what these give back: anything else may have been done over since. */
export const shownIn = (change: Change, given: readonly Edit[]): Change => ({
  ...change,
  shows: change.shows.filter(edit => given.some(one => covers(one, edit))),
});
